import { describe, expect, it } from "vitest"
import {
  buildConversationCsv,
  parseConversationExportFormat,
  renderConversationPdf,
  type ExportableMessage,
} from "./conversation-export"

const messages: ExportableMessage[] = [
  {
    senderName: "Alice Martin",
    type: "TEXT",
    content: "Bonjour ; comment ça va ?",
    createdAt: "2026-12-21T10:00:00.000Z",
    deletedAt: null,
  },
  {
    senderName: "Bob Durand",
    type: "IMAGE",
    content: "",
    attachmentName: "photo.png",
    attachmentMime: "image/png",
    createdAt: "2026-12-21T10:05:00.000Z",
    deletedAt: null,
  },
  {
    senderName: "Alice Martin",
    type: "TEXT",
    content: 'Ligne avec "guillemets"\net retour',
    createdAt: "2026-12-21T10:10:00.000Z",
    deletedAt: "2026-12-21T10:11:00.000Z",
  },
  {
    senderName: "Bob Durand",
    type: "TEXT",
    content: 'Toujours "là"\nets un saut',
    createdAt: "2026-12-21T10:12:00.000Z",
    deletedAt: null,
  },
]

describe("parseConversationExportFormat", () => {
  it("accepte csv et pdf", () => {
    expect(parseConversationExportFormat("csv")).toBe("csv")
    expect(parseConversationExportFormat("pdf")).toBe("pdf")
  })

  it("refuse les autres valeurs", () => {
    expect(parseConversationExportFormat("xlsx")).toBeNull()
    expect(parseConversationExportFormat(null)).toBeNull()
    expect(parseConversationExportFormat("")).toBeNull()
  })
})

describe("buildConversationCsv", () => {
  it("génère un CSV avec BOM, en-tête et séparateur point-virgule", () => {
    const csv = buildConversationCsv(messages)
    expect(csv.startsWith("\uFEFF")).toBe(true)
    expect(csv).toContain("Date;Auteur;Type;Contenu;Pièce jointe")
    expect(csv).toContain("Alice Martin")
    expect(csv).toContain("photo.png")
  })

  it("échappe les cellules contenant un séparateur, des guillemets ou un saut de ligne", () => {
    const csv = buildConversationCsv(messages)
    expect(csv).toContain('"Bonjour ; comment ça va ?"')
    expect(csv).toContain('"Toujours ""là""\nets un saut"')
  })

  it("masque le contenu d'un message supprimé pour tout le monde", () => {
    const csv = buildConversationCsv(messages)
    expect(csv).toContain("SUPPRIMÉ")
    expect(csv).toContain("(message supprimé)")
    expect(csv).not.toContain("Ligne avec \"\"guillemets\"\"\net retour\";")
  })

  it("gère une conversation vide", () => {
    const csv = buildConversationCsv([])
    expect(csv.trim().split("\r\n")).toHaveLength(1)
  })
})

describe("renderConversationPdf", () => {
  it("produit un PDF valide avec les messages", async () => {
    const pdf = await renderConversationPdf(messages, {
      otherName: "Bob Durand",
      generatedAt: new Date("2026-12-21T12:00:00.000Z"),
    })
    expect(pdf.length).toBeGreaterThan(500)
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")
    expect(pdf.subarray(-6).toString()).toContain("%%EOF")
  })

  it("produit un PDF même sans message", async () => {
    const pdf = await renderConversationPdf([])
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-")
  })
})
