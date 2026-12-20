import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@nba/lib/db"
import { requireRole, handleAuthError } from "@nba/lib/auth-utils"
import { rateLimitMiddleware } from "@nba/lib/rate-limit"
import { logAuditEvent } from "@nba/lib/services/audit"

const rl = rateLimitMiddleware({ window: 60, max: 10 })

export async function POST(req: NextRequest) {
  try {
    const admin = await requireRole(["ADMIN", "SUPER_ADMIN"])
    const rlRes = await rl(req, "fraud:force-2fa")
    if (rlRes) return rlRes
    const { userId } = await req.json()
    if (!userId) return NextResponse.json({ error: "userId requis" }, { status: 400 })

    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } })
    if (!user) return NextResponse.json({ error: "Utilisateur introuvable" }, { status: 404 })

    await prisma.securityPolicy.upsert({
      where: { userId },
      update: { require2fa: true },
      create: { userId, require2fa: true },
    })

    await logAuditEvent({
      userId: admin.user.id,
      action: "FORCE_2FA",
      resourceType: "user",
      resourceId: userId,
      details: { targetEmail: user.email },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    return handleAuthError(error)
  }
}
