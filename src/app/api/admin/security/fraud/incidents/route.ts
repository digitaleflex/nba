import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@nba/lib/db"
import { requireRole, handleAuthError } from "@nba/lib/auth-utils"
import { rateLimitMiddleware } from "@nba/lib/rate-limit"
import { correlateIncidents, type IncidentKind } from "@nba/lib/security/incident-correlator"
import { toTimelineEvent } from "@nba/lib/security/timeline-events"
import type { Prisma } from "@nba/generated/prisma/client"

const rl = rateLimitMiddleware({ window: 10, max: 30 })

const KINDS: IncidentKind[] = ["BRUTE_FORCE", "SESSION_HIJACK", "IMPOSSIBLE_TRAVEL", "ACCOUNT_TAKEOVER"]
const MAX_EVENTS = 500

export async function GET(req: NextRequest) {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"])
    const rlRes = await rl(req, "fraud:incidents")
    if (rlRes) return rlRes

    const sp = req.nextUrl.searchParams
    const userId = sp.get("userId")?.trim() || undefined
    const kindParam = sp.get("kind")?.trim().toUpperCase()
    const kind = KINDS.includes(kindParam as IncidentKind) ? (kindParam as IncidentKind) : undefined
    const hours = Math.min(24 * 30, Math.max(1, Number(sp.get("hours")) || 24 * 7))

    const where: Prisma.SecurityEventWhereInput = {
      createdAt: { gte: new Date(Date.now() - hours * 3600 * 1000) },
    }
    if (userId) where.userId = userId

    const rows = await prisma.securityEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: MAX_EVENTS,
      include: { user: { select: { name: true, email: true } } },
    })

    const incidents = correlateIncidents(rows.map(toTimelineEvent))
      .filter((i) => !kind || i.kind === kind)

    return NextResponse.json({
      incidents,
      eventCount: rows.length,
      truncated: rows.length === MAX_EVENTS,
      hours,
      openCount: incidents.filter((i) => i.status === "open").length,
    })
  } catch (error) {
    return handleAuthError(error)
  }
}
