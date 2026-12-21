import { NextRequest, NextResponse } from "next/server"
import { requireActiveUser, handleAuthError } from "@nba/lib/auth-utils"
import { rateLimitMiddleware } from "@nba/lib/rate-limit"
import { validateOrThrow, groupConversationSchema, ValidationError } from "@nba/lib/validations"
import { createGroupConversation } from "@nba/lib/services/messaging"

const groupRateLimit = rateLimitMiddleware({ window: 60, max: 10 })

/**
 * (Membre) Crée une conversation de groupe avec un ou plusieurs admins.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireActiveUser()
    const limited = await groupRateLimit(req, session.user.id)
    if (limited) return limited
    const body = await req.json().catch(() => ({}))
    const { title, participantIds, content } = validateOrThrow(groupConversationSchema, body)

    const { conversationId, message } = await createGroupConversation(session.user.id, {
      title,
      participantIds,
      content,
    })
    return NextResponse.json({ conversationId, message })
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return handleAuthError(error)
  }
}
