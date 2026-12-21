import { prisma } from "@nba/lib/db"
import { AuthError } from "@nba/lib/auth-utils"
import { msg } from "../messages"
import {
  buildConversationCsv,
  renderConversationPdf,
  type ConversationExportFormat,
  type ExportableMessage,
} from "../conversation-export"

export interface ConversationExportFile {
  filename: string
  contentType: string
  body: string | Uint8Array<ArrayBuffer>
}

/**
 * Exporte une conversation en PDF ou CSV. Réservé aux participants de la
 * conversation (membre comme admin) : un utilisateur extérieur reçoit un 404.
 */
export async function exportConversation(
  conversationId: string,
  userId: string,
  format: ConversationExportFormat,
): Promise<ConversationExportFile> {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, participants: { some: { userId } } },
    include: {
      participants: { include: { user: { select: { id: true, name: true } } } },
    },
  })
  if (!conversation) throw new AuthError(msg.support.CONVERSATION_NOT_FOUND, 404)

  const other = conversation.participants.find((p) => p.userId !== userId)?.user ?? null

  const messages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: "asc" },
    include: { sender: { select: { name: true } } },
  })

  const rows: ExportableMessage[] = messages.map((m) => ({
    senderName: m.sender.name,
    type: m.type,
    content: m.content,
    attachmentName: m.attachmentName,
    attachmentMime: m.attachmentMime,
    createdAt: m.createdAt.toISOString(),
    deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
  }))

  const options = { otherName: other?.name ?? null, generatedAt: new Date() }
  const filename = `conversation-${conversationId.slice(0, 8)}`

  if (format === "csv") {
    return {
      filename: `${filename}.csv`,
      contentType: "text/csv; charset=utf-8",
      body: buildConversationCsv(rows),
    }
  }

  const pdf = await renderConversationPdf(rows, options)
  return {
    filename: `${filename}.pdf`,
    contentType: "application/pdf",
    body: new Uint8Array(pdf),
  }
}
