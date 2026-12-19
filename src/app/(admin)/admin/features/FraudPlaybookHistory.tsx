"use client"

import { useCallback, useEffect, useState } from "react"
import { Card, CardContent, Badge, Button, EmptyState, cn } from "@nba/design-system"
import { CheckCircle2, Loader2, MinusCircle, RefreshCw, Search, ShieldAlert, X, XCircle } from "lucide-react"
import { toast } from "sonner"
import type { StepResult } from "@nba/lib/security/playbook-log"
import { fmtDateTime } from "./fraud-shared"

type ExecutionStatus = "SUCCESS" | "PARTIAL" | "FAILED"

interface Execution {
  id: string
  playbookId: string
  playbookName: string
  severity: string | null
  status: ExecutionStatus
  steps: StepResult[]
  durationMs: number | null
  createdAt: string
  user: { name: string; email: string } | null
}

interface HistoryResponse {
  executions: Execution[]
  counts: Partial<Record<ExecutionStatus, number>>
  hours: number
}

interface PlaybookOption { id: string; name: string; severity: string; detectType: string; steps: number }

const STATUS_STYLE: Record<ExecutionStatus, { label: string; badge: string; icon: typeof CheckCircle2 }> = {
  SUCCESS: { label: "Succès", badge: "text-success border-emerald-500/30", icon: CheckCircle2 },
  PARTIAL: { label: "Partiel", badge: "text-amber-600 border-amber-500/30", icon: MinusCircle },
  FAILED: { label: "Échec", badge: "text-destructive border-destructive/30", icon: XCircle },
}

const STEP_STYLE = {
  ok: { icon: CheckCircle2, text: "text-success" },
  failed: { icon: XCircle, text: "text-destructive" },
  skipped: { icon: MinusCircle, text: "text-muted-foreground" },
} as const

export function FraudPlaybookHistory() {
  const [data, setData] = useState<HistoryResponse | null>(null)
  const [playbooks, setPlaybooks] = useState<PlaybookOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [playbookId, setPlaybookId] = useState("")
  const [status, setStatus] = useState("")
  const [hours, setHours] = useState(24 * 7)
  const [email, setEmail] = useState("")
  const [userId, setUserId] = useState("")
  const [userLabel, setUserLabel] = useState("")

  useEffect(() => {
    fetch("/api/admin/security/fraud/playbook")
      .then((r) => (r.ok ? r.json() : { playbooks: [] }))
      .then((d) => setPlaybooks(d.playbooks ?? []))
      .catch(() => {})
  }, [])

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams({ hours: String(hours) })
      if (playbookId) p.set("playbookId", playbookId)
      if (status) p.set("status", status)
      if (userId) p.set("userId", userId)
      const res = await fetch(`/api/admin/security/fraud/playbook-history?${p}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData(await res.json())
      setError(null)
    } catch {
      setError("Erreur de chargement de l'historique des playbooks. Réessaie.")
    } finally {
      setLoading(false)
    }
  }, [hours, playbookId, status, userId])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh() }, [refresh])

  async function searchUser() {
    if (!email.trim()) return
    const res = await fetch(`/api/admin/members/search?email=${encodeURIComponent(email.trim())}`)
    if (!res.ok) { toast.error("Aucun compte trouvé avec cet email."); return }
    const d = await res.json()
    setUserId(d.id)
    setUserLabel(d.email || email.trim())
  }

  const executions = data?.executions ?? []
  const counts = data?.counts ?? {}

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <label htmlFor="history-playbook" className="text-xs font-medium text-muted-foreground">Playbook</label>
              <select id="history-playbook" className="px-3 py-2 text-sm rounded-lg border bg-background max-w-[240px]" value={playbookId} onChange={(e) => setPlaybookId(e.target.value)}>
                <option value="">Tous</option>
                {playbooks.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.severity})</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="history-status" className="text-xs font-medium text-muted-foreground">Statut</label>
              <select id="history-status" className="px-3 py-2 text-sm rounded-lg border bg-background" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">Tous</option>
                {(Object.keys(STATUS_STYLE) as ExecutionStatus[]).map((s) => <option key={s} value={s}>{STATUS_STYLE[s].label}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="history-hours" className="text-xs font-medium text-muted-foreground">Période</label>
              <select id="history-hours" className="px-3 py-2 text-sm rounded-lg border bg-background" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                <option value={24}>24 h</option>
                <option value={24 * 7}>7 jours</option>
                <option value={24 * 30}>30 jours</option>
              </select>
            </div>
            <div className="flex-1 min-w-[180px] space-y-1">
              <label htmlFor="history-email" className="text-xs font-medium text-muted-foreground">Utilisateur</label>
              <div className="flex gap-2">
                <input id="history-email" className="flex-1 px-3 py-2 text-sm rounded-lg border bg-background" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") searchUser() }} />
                <Button size="sm" variant="outline" onClick={searchUser} aria-label="Rechercher l'utilisateur"><Search className="size-4" /></Button>
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={refresh} disabled={loading}>
              {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              <span className="ml-1">Actualiser</span>
            </Button>
          </div>
          {userId && (
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">Utilisateur : {userLabel}</Badge>
              <button onClick={() => { setUserId(""); setUserLabel(""); setEmail("") }} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-0.5 cursor-pointer">
                <X className="size-3" /> effacer
              </button>
            </div>
          )}
        </CardContent>
      </Card>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {loading && !data ? (
        <div className="flex justify-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>
      ) : executions.length === 0 ? (
        <EmptyState icon={ShieldAlert} title="Aucune exécution de playbook" description="Aucun playbook n'a été exécuté sur la période avec ces filtres." />
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            {executions.length} exécution{executions.length > 1 ? "s" : ""} affichée{executions.length > 1 ? "s" : ""} · succès {counts.SUCCESS ?? 0} · partiel {counts.PARTIAL ?? 0} · échec {counts.FAILED ?? 0}
          </p>
          <div className="space-y-3" role="region" aria-label="Historique des playbooks">
            {executions.map((exec) => {
              const st = STATUS_STYLE[exec.status]
              const Icon = st.icon
              return (
                <Card key={exec.id}>
                  <CardContent className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold flex items-center gap-1.5">
                          <Icon className={cn("size-4", exec.status === "SUCCESS" ? "text-success" : exec.status === "PARTIAL" ? "text-amber-600" : "text-destructive")} aria-hidden="true" />
                          {exec.playbookName} <span className="text-xs font-normal text-muted-foreground">({exec.playbookId})</span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {fmtDateTime(exec.createdAt)}
                          {exec.user ? ` · ${exec.user.email}` : " · utilisateur inconnu"}
                          {exec.durationMs != null ? ` · ${exec.durationMs} ms` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {exec.severity && <Badge variant="outline" className="text-xs">{exec.severity}</Badge>}
                        <Badge variant="outline" className={cn("text-xs", st.badge)}>{st.label}</Badge>
                      </div>
                    </div>
                    <ol className="space-y-1.5">
                      {exec.steps.map((step) => {
                        const ss = STEP_STYLE[step.status] ?? STEP_STYLE.skipped
                        const StepIcon = ss.icon
                        return (
                          <li key={`${step.order}-${step.action}`} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                            <span className="text-muted-foreground font-mono w-5 text-right">{step.order}.</span>
                            <StepIcon className={cn("size-3.5", ss.text)} aria-hidden="true" />
                            <span className="font-medium">{step.action}</span>
                            {step.error && <span className="text-destructive break-words">{step.error}</span>}
                          </li>
                        )
                      })}
                    </ol>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
