import { NextRequest, NextResponse } from "next/server"
import { requireRole, handleAuthError } from "@nba/lib/auth-utils"
import {
  validateOrThrow,
  groupParticipantsSchema,
  removeGroupParticipantSchema,
  ValidationError,
} from "@nba/lib/validations"
import { addGroupParticipants, removeGroupParticipant } from "@nba/lib/services/messaging"

/**
 * (Admin) Ajoute des participants à un groupe.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  try {
    const session = await requireRole(["ADMIN", "SUPER_ADMIN"])
    const { conversationId } = await params
    const body = await req.json().catch(() => ({}))
    const { userIds } = validateOrThrow(groupParticipantsSchema, body)
    const { added } = await addGroupParticipants(conversationId, session.user.id, userIds)
    return NextResponse.json({ added })
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return handleAuthError(error)
  }
}

/**
 * (Admin) Retire un participant (ou quitte le groupe si `userId` est le sien).
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  try {
    const session = await requireRole(["ADMIN", "SUPER_ADMIN"])
    const { conversationId } = await params
    const body = await req.json().catch(() => ({}))
    const { userId } = validateOrThrow(removeGroupParticipantSchema, body)
    await removeGroupParticipant(conversationId, session.user.id, userId)
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return handleAuthError(error)
  }
}
