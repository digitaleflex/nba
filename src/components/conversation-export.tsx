"use client"

import { useState } from "react"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@nba/design-system"
import { Download, FileSpreadsheet, FileText } from "lucide-react"

/**
 * Bouton d'export d'une conversation (CSV/PDF). L'API vérifie côté serveur
 * que l'utilisateur est bien participant de la conversation.
 */
export function ConversationExportButton({
  conversationId,
  apiBase,
}: {
  conversationId: string
  apiBase: string
}) {
  const [open, setOpen] = useState(false)

  function download(format: "csv" | "pdf") {
    const link = document.createElement("a")
    link.href = `${apiBase}/${conversationId}/export?format=${format}`
    link.rel = "noopener"
    document.body.appendChild(link)
    link.click()
    link.remove()
    setOpen(false)
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="ml-auto gap-1.5"
        onClick={() => setOpen(true)}
      >
        <Download className="size-4" /> Exporter
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Exporter la conversation</DialogTitle>
            <DialogDescription>
              Choisis le format du fichier. Seuls les participants de cette conversation
              peuvent l&apos;exporter.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 sm:grid-cols-2">
            <Button variant="outline" className="justify-start gap-2" onClick={() => download("csv")}>
              <FileSpreadsheet className="size-4" /> CSV
            </Button>
            <Button variant="outline" className="justify-start gap-2" onClick={() => download("pdf")}>
              <FileText className="size-4" /> PDF
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
