"use client"

import { AnalyticsEvents } from "@nba/lib/analytics"
import { useCoachEvents } from "@nba/hooks/use-coach-events"
import { X, Lightbulb, AlertTriangle, Sparkles, BrainCircuit } from "lucide-react"
import type { CoachMessage } from "@nba/lib/coach/providers/types"

const severityConfig = {
  warning: {
    icon: AlertTriangle,
    bg: "bg-amber-500/10 border-amber-500/30",
    text: "text-amber-500",
  },
  tip: {
    icon: Lightbulb,
    bg: "bg-primary/10 border-primary/30",
    text: "text-primary",
  },
  insight: {
    icon: BrainCircuit,
    bg: "bg-primary/10 border-primary/30",
    text: "text-primary",
  },
  achievement: {
    icon: Sparkles,
    bg: "bg-success/10 border-success/30",
    text: "text-success",
  },
}

export function CoachIA() {
  const { messages, dismiss } = useCoachEvents({
    max: 5,
    onMessage: (msg) => AnalyticsEvents.coachMessageShown(msg.rule ?? "unknown"),
  })

  if (messages.length === 0) return null

  const latest = messages[0]
  const cfg = severityConfig[latest.severity]

  return (
    <div className="fixed bottom-20 right-4 left-4 z-40 max-w-sm w-auto ml-auto md:bottom-4 md:left-auto md:w-full animate-in slide-in-from-bottom-4 duration-300">
      <div className={`rounded-md border p-4 shadow-lg backdrop-blur-xl ${cfg.bg} bg-card/95`}>
        <div className="flex items-start gap-3">
          <div className={`flex size-8 shrink-0 items-center justify-center rounded-full ${cfg.bg}`}>
            <cfg.icon className={`size-4 ${cfg.text}`} />
          </div>
          <div className="flex-1 min-w-0">
            <p className={`text-sm font-semibold ${cfg.text}`}>{latest.title}</p>
            <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{latest.body}</p>
          </div>
          <button
            onClick={() => dismiss(latest.id)}
            className="shrink-0 text-muted-foreground hover:text-foreground transition-colors"
            aria-label="Fermer"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
