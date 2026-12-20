import { NextResponse } from "next/server"
import { prisma } from "@nba/lib/db"
import { requireActiveUser, handleAuthError } from "@nba/lib/auth-utils"

/** Résumé de sécurité du membre pour le badge du header (#292). */
export async function GET() {
  try {
    const session = await requireActiveUser()
    const userId = session.user.id
    const since = new Date(Date.now() - 24 * 3600 * 1000)

    const [sessions, suspiciousEvents24h, lastEvent] = await Promise.all([
      prisma.session.findMany({
        where: { userId, expiresAt: { gt: new Date() } },
        select: { riskScore: true, isHighRisk: true },
      }),
      prisma.securityEvent.count({
        where: { userId, createdAt: { gte: since }, severity: { in: ["HIGH", "CRITICAL"] } },
      }),
      prisma.securityEvent.findFirst({
        where: { userId },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
    ])

    const riskScore = Math.max(0, ...sessions.map((s) => s.riskScore ?? 0))
    const riskLevel = riskScore >= 70 ? "élevé" : riskScore >= 40 ? "modéré" : "faible"

    return NextResponse.json({
      monitored: true,
      riskScore,
      riskLevel,
      activeSessions: sessions.length,
      suspiciousEvents24h,
      lastCheckAt: lastEvent?.createdAt ?? null,
    })
  } catch (error) {
    return handleAuthError(error)
  }
}
