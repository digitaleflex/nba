import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@nba/lib/db"
import { requireRole, handleAuthError } from "@nba/lib/auth-utils"
import { rateLimitMiddleware } from "@nba/lib/rate-limit"
import { getRedisConnection, notificationDeliveryQueue, signalDistributionQueue } from "@nba/lib/queue"
import { getAllCircuitStates } from "@nba/lib/circuit-breaker"

const rl = rateLimitMiddleware({ window: 10, max: 30 })

export type ComponentStatus = "ok" | "degraded" | "down"
export type HealthComponent = {
  id: string
  label: string
  status: ComponentStatus
  detail: string
  metrics?: Record<string, number | string>
}

async function safe(check: () => Promise<Omit<HealthComponent, "id" | "label">>, fallbackDetail = "Injoignable"): Promise<Omit<HealthComponent, "id" | "label">> {
  try {
    return await check()
  } catch {
    return { status: "down", detail: fallbackDetail }
  }
}

export async function GET(req: NextRequest) {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"])
    const rlRes = await rl(req, "fraud:health")
    if (rlRes) return rlRes

    const since = new Date(Date.now() - 3600 * 1000)
    const components: HealthComponent[] = []

    // Base de données + volumétrie des événements de sécurité
    let lastEventAt: string | null = null
    components.push({
      id: "database",
      label: "Base de données",
      ...(await safe(async () => {
        const t0 = Date.now()
        const [count, last] = await Promise.all([
          prisma.securityEvent.count({ where: { createdAt: { gte: since } } }),
          prisma.securityEvent.findFirst({ orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
        ])
        lastEventAt = last?.createdAt.toISOString() ?? null
        return { status: "ok" as const, detail: `Répond en ${Date.now() - t0} ms · ${count} événement${count > 1 ? "s" : ""} de sécurité sur 1 h`, metrics: { eventsLastHour: count } }
      })),
    })

    // Redis
    let redisOk = false
    const redis = getRedisConnection()
    const redisCheck = await safe(async () => {
      if (!redis) throw new Error("non configuré")
      const t0 = Date.now()
      const pong = await redis.ping()
      if (pong !== "PONG") throw new Error(`réponse ${pong}`)
      redisOk = true
      return { status: "ok" as const, detail: `PONG en ${Date.now() - t0} ms`, metrics: { latencyMs: Date.now() - t0 } }
    }, "Redis ne répond pas")
    components.push({ id: "redis", label: "Redis", ...redisCheck })

    // Files BullMQ
    components.push({
      id: "queues",
      label: "Files d'attente",
      ...(await safe(async () => {
        if (!redisOk) return { status: "down" as const, detail: "Dépend de Redis (indisponible)" }
        const [notif, signals] = await Promise.all([
          notificationDeliveryQueue.getJobCounts("waiting", "active", "failed", "delayed"),
          signalDistributionQueue.getJobCounts("waiting", "active", "failed", "delayed"),
        ])
        const sum = (k: string) => (notif[k] ?? 0) + (signals[k] ?? 0)
        const failed = sum("failed")
        const waiting = sum("waiting")
        const active = sum("active")
        return {
          status: failed > 0 ? ("degraded" as const) : ("ok" as const),
          detail: `${waiting} en attente · ${active} actifs · ${failed} échec${failed > 1 ? "s" : ""}`,
          metrics: { waiting, active, failed, delayed: sum("delayed") },
        }
      })),
    })

    // Moteur de risque : événements scorés sur 1 h
    components.push({
      id: "risk-engine",
      label: "Moteur de risque",
      ...(await safe(async () => {
        const [scored, max] = await Promise.all([
          prisma.securityEvent.count({ where: { createdAt: { gte: since }, riskScore: { gt: 0 } } }),
          prisma.securityEvent.aggregate({ where: { createdAt: { gte: since } }, _max: { riskScore: true } }),
        ])
        const maxScore = max._max.riskScore ?? 0
        return {
          status: maxScore >= 80 ? ("degraded" as const) : ("ok" as const),
          detail: `${scored} évaluation${scored > 1 ? "s" : ""} sur 1 h · score max ${maxScore}`,
          metrics: { scored, maxScore },
        }
      })),
    })

    // Règles : déclenchements (événements HIGH/CRITICAL) sur 1 h
    components.push({
      id: "rules",
      label: "Règles de détection",
      ...(await safe(async () => {
        const triggers = await prisma.securityEvent.count({ where: { createdAt: { gte: since }, severity: { in: ["HIGH", "CRITICAL"] } } })
        return {
          status: triggers > 0 ? ("degraded" as const) : ("ok" as const),
          detail: `${triggers} déclenchement${triggers > 1 ? "s" : ""} sur 1 h`,
          metrics: { triggers },
        }
      })),
    })

    // Réputation IP : IPs bloquées en cache + disjoncteurs dédiés
    const circuitStates = getAllCircuitStates()
    const openCircuits = Object.entries(circuitStates).filter(([, v]) => v.state === "open")
    components.push({
      id: "ip-reputation",
      label: "Réputation IP",
      ...(await safe(async () => {
        let blocked = 0
        if (redisOk && redis) {
          let cursor = "0"
          do {
            const [next, keys] = await redis.scan(cursor, "MATCH", "blocked:ip:*", "COUNT", 100)
            cursor = next
            blocked += keys.length
          } while (cursor !== "0" && blocked < 1000)
        }
        const open = openCircuits.filter(([name]) => /ip|reputation/i.test(name))
        return {
          status: open.length > 0 ? ("degraded" as const) : ("ok" as const),
          detail: `${blocked} IP${blocked > 1 ? "s" : ""} bloquée${blocked > 1 ? "s" : ""}${open.length > 0 ? ` · ${open.length} disjoncteur(s) ouvert(s)` : ""}`,
          metrics: { blockedIps: blocked },
        }
      })),
    })

    // Disjoncteurs globaux
    components.push({
      id: "circuit-breakers",
      label: "Disjoncteurs",
      status: openCircuits.length > 0 ? "degraded" : "ok",
      detail: openCircuits.length > 0
        ? `${openCircuits.length} ouvert${openCircuits.length > 1 ? "s" : ""} : ${openCircuits.map(([name]) => name).join(", ")}`
        : Object.keys(circuitStates).length === 0
          ? "Aucun disjoncteur enregistré"
          : `${Object.keys(circuitStates).length} fermé${Object.keys(circuitStates).length > 1 ? "s" : ""}`,
      metrics: { open: openCircuits.length, total: Object.keys(circuitStates).length },
    })

    const status: ComponentStatus = components.some((c) => c.status === "down")
      ? "down"
      : components.some((c) => c.status === "degraded")
        ? "degraded"
        : "ok"

    return NextResponse.json({ status, checkedAt: new Date().toISOString(), lastEventAt, components })
  } catch (error) {
    return handleAuthError(error)
  }
}
