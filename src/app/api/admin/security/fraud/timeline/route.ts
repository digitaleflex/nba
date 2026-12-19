import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@nba/lib/db"
import { requireRole, handleAuthError } from "@nba/lib/auth-utils"
import { rateLimitMiddleware } from "@nba/lib/rate-limit"
import { CATALOG } from "@nba/lib/security/security-event-catalog"
import { groupIncidents, type TimelineEvent } from "@nba/lib/security/incident-timeline"
import type { Prisma, SecurityEventType, SecuritySeverity } from "@nba/generated/prisma/client"

const rl = rateLimitMiddleware({ window: 10, max: 30 })

const SEVERITIES: SecuritySeverity[] = ["INFO", "WARNING", "HIGH", "CRITICAL"]
const MAX_EVENTS = 500

export async function GET(req: NextRequest) {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"])
    const rlRes = await rl(req, "fraud:timeline")
    if (rlRes) return rlRes

    const sp = req.nextUrl.searchParams
    const userId = sp.get("userId")?.trim() || undefined
    const severity = (sp.get("severity") ?? "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter((s): s is SecuritySeverity => SEVERITIES.includes(s as SecuritySeverity))
    const typeParam = sp.get("type")?.trim()
    const type = typeParam && typeParam in CATALOG ? (typeParam as SecurityEventType) : undefined
    const windowMinutes = Math.min(240, Math.max(5, Number(sp.get("window")) || 30))
    const hours = Math.min(24 * 30, Math.max(1, Number(sp.get("hours")) || 24 * 7))

    const where: Prisma.SecurityEventWhereInput = {
      createdAt: { gte: new Date(Date.now() - hours * 3600 * 1000) },
    }
    if (userId) where.userId = userId
    if (severity.length > 0) where.severity = { in: severity }
    if (type) where.type = type

    const rows = await prisma.securityEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: MAX_EVENTS,
      include: { user: { select: { name: true, email: true } } },
    })

    const events: TimelineEvent[] = rows.map((e) => ({
      id: e.id,
      userId: e.userId,
      type: e.type,
      severity: e.severity,
      riskScore: e.riskScore,
      ipAddress: e.ipAddress,
      sessionId: e.sessionId,
      acknowledged: Boolean((e.details as Record<string, unknown> | null)?.acknowledgedAt),
      createdAt: e.createdAt.toISOString(),
      user: e.user,
    }))

    const incidents = groupIncidents(events, windowMinutes)
    const types = [...new Set(events.map((e) => e.type))].sort()

    return NextResponse.json({
      incidents,
      eventCount: events.length,
      truncated: rows.length === MAX_EVENTS,
      windowMinutes,
      hours,
      types,
    })
  } catch (error) {
    return handleAuthError(error)
  }
}
