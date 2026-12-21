import PDFDocument from "pdfkit"

export type ConversationExportFormat = "csv" | "pdf"

export function parseConversationExportFormat(
  value: string | null | undefined,
): ConversationExportFormat | null {
  return value === "csv" || value === "pdf" ? value : null
}

/** Message minimal nécessaire à un export (indépendant de Prisma). */
export interface ExportableMessage {
  senderName: string
  type: string
  content: string
  attachmentName?: string | null
  attachmentMime?: string | null
  createdAt: string
  deletedAt?: string | null
}

export interface ConversationExportOptions {
  otherName?: string | null
  generatedAt?: Date
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
  })
}

function formatDateOnly(date: Date): string {
  return date.toLocaleDateString("fr-FR")
}

function attachmentLabel(m: ExportableMessage): string {
  if (m.attachmentName) return m.attachmentName
  if (m.attachmentMime) return m.attachmentMime
  return ""
}

function messageBody(m: ExportableMessage): string {
  return m.deletedAt ? "(message supprimé)" : m.content
}

/** Échappe une cellule CSV (séparateur `;`, guillemets RFC 4180). */
function csvCell(value: string): string {
  if (/[";\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`
  return value
}

/**
 * Construit un CSV lisible dans Excel/LibreOffice FR (séparateur `;`, BOM
 * UTF-8 pour les accents).
 */
export function buildConversationCsv(messages: ExportableMessage[]): string {
  const header = ["Date", "Auteur", "Type", "Contenu", "Pièce jointe"]
  const lines = [header.join(";")]
  for (const m of messages) {
    lines.push(
      [
        formatDate(m.createdAt),
        m.senderName,
        m.deletedAt ? "SUPPRIMÉ" : m.type,
        messageBody(m),
        attachmentLabel(m),
      ]
        .map((v) => csvCell(String(v)))
        .join(";"),
    )
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n"
}

/**
 * Construit un PDF de la conversation : en-tête, puis chaque message avec
 * date, auteur, contenu et pièce jointe éventuelle.
 */
export function renderConversationPdf(
  messages: ExportableMessage[],
  opts: ConversationExportOptions = {},
): Promise<Buffer> {
  const doc = new PDFDocument({
    size: "A4",
    margins: { top: 50, bottom: 50, left: 50, right: 50 },
    info: {
      Title: "Export de conversation",
      Author: "NBA — Never Broke Again",
      Subject: "Conversation",
    },
  })

  const chunks: Buffer[] = []
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk))
    doc.on("end", () => resolve(Buffer.concat(chunks)))
    doc.on("error", reject)
  })

  const font = "Helvetica"
  const bold = "Helvetica-Bold"
  const italic = "Helvetica-Oblique"
  const width = 495

  doc.fontSize(18).font(bold).fillColor("#111").text("Export de conversation", 50, 50)
  if (opts.otherName) {
    doc.fontSize(11).font(font).fillColor("#444").text(`Avec ${opts.otherName}`, 50, 76)
  }
  doc
    .fontSize(8)
    .font(font)
    .fillColor("#666")
    .text(
      `Généré le ${formatDateOnly(opts.generatedAt ?? new Date())} — ${messages.length} message${messages.length > 1 ? "s" : ""}`,
      50,
      94,
    )
  doc.moveTo(50, 110).lineTo(545, 110).strokeColor("#ccc").stroke()

  let y = 126
  for (const m of messages) {
    if (y > 700) {
      doc.addPage()
      y = 50
    }
    doc
      .fontSize(8)
      .font(font)
      .fillColor("#666")
      .text(formatDate(m.createdAt), 50, y, { width })
    doc
      .fontSize(10)
      .font(bold)
      .fillColor("#111")
      .text(m.senderName, 50, doc.y + 1, { width })
    doc
      .fontSize(10)
      .font(font)
      .fillColor("#111")
      .text(messageBody(m) || " ", 50, doc.y + 2, { width })
    const attachment = attachmentLabel(m)
    if (attachment) {
      doc
        .fontSize(8)
        .font(italic)
        .fillColor("#666")
        .text(`Pièce jointe : ${attachment}`, 50, doc.y + 1, { width })
    }
    y = doc.y + 10
    doc.moveTo(50, y).lineTo(545, y).strokeColor("#eee").stroke()
    y += 10
  }

  doc.end()
  return done
}
