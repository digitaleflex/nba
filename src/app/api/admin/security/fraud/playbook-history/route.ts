import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@nba/lib/db"
import { requireRole, handleAuthError } from "@nba/lib/auth-utils"
import { rateLimitMiddleware } from "@nba/lib/rate-limit"
import type { Prisma } from "@nba/generated/prisma/client"

const rl = rateLimitMiddleware({ window: 10, max: 30 })

export async function GET(req: NextRequest) {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"])
    const rlRes = await rl(req, "fraud:playbook-history")
    if (rlRes) return rlRes

    const sp = req.nextUrl.searchParams
    const playbookId = sp.get("playbookId")?.trim() || undefined
    const userId = sp.get("userId")?.trim() || undefined
    const status = sp.get("status")?.trim().toUpperCase()
    const hours = Math.min(24 * 30, Math.max(1, Number(sp.get("hours")) || 24 * 7))
    const take = Math.min(100, Math.max(1, Number(sp.get("limit")) || 50))

    const where: Prisma.PlaybookExecutionWhereInput = {
      createdAt: { gte: new Date(Date.now() - hours * 3600 * 1000) },
    }
    if (playbookId) where.playbookId = playbookId
    if (userId) where.userId = userId
    if (status && ["SUCCESS", "PARTIAL", "FAILED"].includes(status)) where.status = status

    const [executions, counts] = await Promise.all([
      prisma.playbookExecution.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take,
        include: { user: { select: { name: true, email: true } } },
      }),
      prisma.playbookExecution.groupBy({ by: ["status"], where, _count: { _all: true } }),
    ])

    return NextResponse.json({
      executions,
      counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
      hours,
    })
  } catch (error) {
    return handleAuthError(error)
  }
}
