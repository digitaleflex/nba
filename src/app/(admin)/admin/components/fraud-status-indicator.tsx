"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ChevronDown, Loader2 } from "lucide-react"
import { Badge, cn } from "@nba/design-system"

type ComponentStatus = "ok" | "degraded" | "down"

interface HealthComponent {
  id: string
  label: string
  status: ComponentStatus
  detail: string
}

interface Health {
  status: ComponentStatus
  checkedAt: string
  lastEventAt: string | null
  components: HealthComponent[]
}

const STATUS_META: Record<ComponentStatus, { label: string; dot: string; text: string; badge: string }> = {
  ok: { label: "Opérationnel", dot: "bg-success", text: "text-success", badge: "text-success border-emerald-500/30" },
  degraded: { label: "Dégradé", dot: "bg-amber-500", text: "text-amber-600", badge: "text-amber-600 border-amber-500/30" },
  down: { label: "En panne", dot: "bg-destructive", text: "text-destructive", badge: "text-destructive border-destructive/30" },
}

export function FraudStatusIndicator() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/security/fraud/health")
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setHealth(await res.json())
      setError(false)
    } catch {
      setError(true)
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); const id = setInterval(load, 60_000); return () => clearInterval(id) }, [load])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
    const onClick = (e: MouseEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener("keydown", onKey)
    document.addEventListener("mousedown", onClick)
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick) }
  }, [open])

  const status: ComponentStatus | null = error ? "down" : health?.status ?? null
  const meta = status ? STATUS_META[status] : null

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="fraud-health-panel"
        className="flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1.5 text-xs hover:bg-muted/40 transition-colors cursor-pointer"
      >
        {meta ? <span className={cn("size-2 rounded-full", meta.dot)} aria-hidden="true" /> : <Loader2 className="size-3 animate-spin" aria-hidden="true" />}
        <span className="font-medium">Anti-fraude : {meta?.label ?? "Vérification…"}</span>
        <ChevronDown className={cn("size-3 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>

      {open && (
        <div
          id="fraud-health-panel"
          role="dialog"
          aria-label="Santé du système anti-fraude"
          className="absolute right-0 z-40 mt-2 w-[min(92vw,22rem)] rounded-lg border bg-card p-4 shadow-lg space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Santé du système anti-fraude</h3>
            {meta && <Badge variant="outline" className={cn("text-xs", meta.badge)}>{meta.label}</Badge>}
          </div>

          {error && !health ? (
            <p className="text-xs text-destructive">Impossible de joindre l&apos;API de santé.</p>
          ) : !health ? (
            <p className="text-xs text-muted-foreground flex items-center gap-1"><Loader2 className="size-3 animate-spin" /> Vérification…</p>
          ) : (
            <ul className="space-y-2">
              {health.components.map((c) => {
                const m = STATUS_META[c.status]
                return (
                  <li key={c.id} className="flex items-start gap-2 text-xs">
                    <span className={cn("mt-1 size-2 shrink-0 rounded-full", m.dot)} aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">{c.label}</p>
                      <p className="text-muted-foreground break-words">{c.detail}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          <p className="text-xs text-muted-foreground border-t pt-2">
            {health ? `Vérifié à ${new Date(health.checkedAt).toLocaleTimeString("fr-FR")}` : "—"} · actualisé toutes les 60 s
          </p>
        </div>
      )}
    </div>
  )
}
