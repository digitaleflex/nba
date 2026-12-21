"use client"

import { useState } from "react"
import { Trash2, Tag } from "lucide-react"
import { cn } from "@nba/design-system"
import { useConfirm } from "@nba/components/confirm-dialog"
import { toast } from "sonner"
import { formatPnl, formatSignedPnl } from "@nba/lib/format-currency"

interface Trade {
  id: string
  pair: string
  direction: string
  result: string
  entryPrice: string
  exitPrice: string
  stopLoss: string | null
  takeProfit: string | null
  lotSize: string
  pnl: string
  spread: string | null
  rrRatio: number | null
  mood: string | null
  confidence: number | null
  strategy: string | null
  setupType: string | null
  note: string | null
  tags: string[]
  tradedAt: string
  signal: { id: string; content: string; createdAt: string } | null
}

const RESULT_COLORS: Record<string, { dot: string; border: string; pnl: string }> = {
  WIN: { dot: "bg-success", border: "border-l-success", pnl: "text-success" },
  LOSS: { dot: "bg-destructive", border: "border-l-destructive", pnl: "text-destructive" },
  BREAKEVEN: { dot: "bg-amber-500", border: "border-l-amber-500", pnl: "text-amber-400" },
}

const MOOD_EMOJI: Record<string, string> = {
  CONFIDENT: "😊", NEUTRAL: "😐", ANXIOUS: "😰", FEARFUL: "😨", GREEDY: "🤑", REVENGE: "😡",
}

function formatDate(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  const diff = now.getTime() - d.getTime()
  if (diff < 86400000 && d.getDate() === now.getDate()) {
    return `Auj. ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
  }
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }) + " " +
    d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
}

export function TradeCard({ trade, onDelete, currency }: { trade: Trade; onDelete: () => void; currency?: string }) {
  const colors = RESULT_COLORS[trade.result] ?? RESULT_COLORS.BREAKEVEN
  const pnl = Number(trade.pnl) || 0
  const hasSL = trade.stopLoss && Number(trade.stopLoss) > 0
  const hasTP = trade.takeProfit && Number(trade.takeProfit) > 0

  const { confirm, node: confirmNode } = useConfirm()

  function handleDelete() {
    confirm({
      title: "Supprimer ce trade ?",
      description: "Le trade sera définitivement supprimé de ton journal.",
      confirmLabel: "Supprimer",
      onConfirm: () => {
        void (async () => {
          try {
            await fetch(`/api/dashboard/journal/trades/${trade.id}`, { method: "DELETE" })
            toast.success("Trade supprimé")
            onDelete()
          } catch {
            toast.error("Erreur")
          }
        })()
      },
    })
  }

  return (
    <div
      role="listitem"
      tabIndex={0}
      className={cn(
      "border-b border-border/40 py-3 transition-colors hover:bg-muted/30",
      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset",
    )}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 space-y-1.5 flex-1">
          <div className="flex items-center gap-2">
            <span className={cn("size-3 rounded-full shrink-0", colors.dot)} />
            <span className="text-sm font-semibold">
              {trade.result === "WIN" ? "Gagné" : trade.result === "LOSS" ? "Perdu" : "BE"}
            </span>
            <span className="text-xs text-muted-foreground">
              {trade.direction} {trade.pair}
            </span>
            <span className={cn("ml-auto text-sm font-mono font-bold tabular-nums shrink-0", colors.pnl)}>
              {formatSignedPnl(pnl, currency, 2)}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
            <span>E {trade.entryPrice}</span>
            <span>S {trade.exitPrice}</span>
            {hasSL && <span className="text-destructive/70">SL {trade.stopLoss}</span>}
            {hasTP && <span className="text-success">TP {trade.takeProfit}</span>}
            <span>Lot {trade.lotSize}</span>
            {trade.rrRatio != null && <span>R:R {trade.rrRatio.toFixed(1)}</span>}
            {Number(trade.spread) > 0 && <span>Spread {formatPnl(trade.spread, currency, 2)}</span>}
          </div>

          <div className="flex items-center gap-2 text-xs flex-wrap">
            {trade.signal && (
              <span className="text-primary/70 truncate max-w-[200px]" title={trade.signal.content}>
                📡 {trade.signal.content.slice(0, 60)}
              </span>
            )}
            {trade.mood && (
              <span className="flex items-center gap-1">
                {MOOD_EMOJI[trade.mood] ?? trade.mood}
                {trade.confidence ? (
                  <span className="text-xs">{'★'.repeat(trade.confidence)}{'☆'.repeat(5 - trade.confidence)}</span>
                ) : null}
              </span>
            )}
            {(trade.strategy || trade.setupType) && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                {trade.strategy && <span className="rounded-full bg-muted px-1.5 py-0.5">{trade.strategy}</span>}
                {trade.setupType && <span className="rounded-full bg-muted px-1.5 py-0.5">{trade.setupType}</span>}
              </span>
            )}
            {trade.tags && trade.tags.length > 0 && (
              <span className="flex items-center gap-1">
                {trade.tags.slice(0, 3).map(t => (
                  <span key={t} className="inline-flex items-center gap-0.5 rounded-full bg-primary/5 px-1.5 py-0.5 text-xs text-primary/70">
                    <Tag className="size-3" />
                    {t}
                  </span>
                ))}
                {trade.tags.length > 3 && <span className="text-xs text-muted-foreground">+{trade.tags.length - 3}</span>}
              </span>
            )}
            <span className="text-muted-foreground ml-auto shrink-0">{formatDate(trade.tradedAt)}</span>
          </div>

          {trade.note && (
            <p className="text-xs text-muted-foreground italic line-clamp-2">{trade.note}</p>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <button onClick={handleDelete} className="size-10 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors" aria-label="Supprimer ce trade">
            <Trash2 className="size-4" />
          </button>
        </div>
      </div>
      {confirmNode}
    </div>
  )
}
