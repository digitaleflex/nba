import { NextRequest, NextResponse } from "next/server"
import { requireRole, handleAuthError } from "@nba/lib/auth-utils"
import { rateLimitMiddleware } from "@nba/lib/rate-limit"
import { exportConversation } from "@nba/lib/services/conversation-export"
import { parseConversationExportFormat } from "@nba/lib/conversation-export"

const exportRateLimit = rateLimitMiddleware({ window: 3600, max: 10 })

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  try {
    const session = await requireRole(["ADMIN", "SUPER_ADMIN"])
    const limited = await exportRateLimit(req, session.user.id)
    if (limited) return limited

    const { conversationId } = await params
    const format = parseConversationExportFormat(req.nextUrl.searchParams.get("format"))
    if (!format) {
      return NextResponse.json({ error: "Format invalide : utilise csv ou pdf." }, { status: 400 })
    }

    const file = await exportConversation(conversationId, session.user.id, format)
    return new NextResponse(file.body, {
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    return handleAuthError(error)
  }
}
