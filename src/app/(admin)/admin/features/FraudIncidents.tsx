"use client"

import { useCallback, useEffect, useState } from "react"
import { Card, CardContent, Badge, Button, EmptyState, cn } from "@nba/design-system"
import { CheckCircle2, Flame, Loader2, RefreshCw, ShieldAlert, Siren, Timer } from "lucide-react"
import { toast } from "sonner"
import type { CorrelatedIncident, IncidentKind } from "@nba/lib/security/incident-correlator"
import type { TimelineEvent } from "@nba/lib/security/incident-timeline"
import { fmtDateTime, fmtTime, severityStyle } from "./fraud-shared"

const KIND_META: Record<IncidentKind, { label: string; icon: typeof Flame }> = {
  BRUTE_FORCE: { label: "Force brute", icon: Flame },
  SESSION_HIJACK: { label: "Détournement de session", icon: Siren },
  IMPOSSIBLE_TRAVEL: { label: "Voyage impossible", icon: Timer },
  ACCOUNT_TAKEOVER: { label: "Prise de compte", icon: ShieldAlert },
}

interface IncidentsResponse {
  incidents: CorrelatedIncident[]
  eventCount: number
  truncated: boolean
  hours: number
  openCount: number
}

export function FraudIncidents() {
  const [data, setData] = useState<IncidentsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [kind, setKind] = useState("")
  const [hours, setHours] = useState(24 * 7)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams({ hours: String(hours) })
      if (kind) p.set("kind", kind)
      const res = await fetch(`/api/admin/security/fraud/incidents?${p}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData(await res.json())
      setError(null)
    } catch {
      setError("Erreur de chargement des incidents. Réessaie.")
    } finally {
      setLoading(false)
    }
  }, [hours, kind])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh(); const id = setInterval(refresh, 30000); return () => clearInterval(id) }, [refresh])

  async function acknowledge(event: TimelineEvent) {
    const res = await fetch(`/api/admin/security/events/${event.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acknowledged: true }),
    })
    if (res.ok) refresh()
    else toast.error("Échec du marquage. Réessaie.")
  }

  const incidents = data?.incidents ?? []

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <label htmlFor="incidents-kind" className="text-xs font-medium text-muted-foreground">Motif</label>
              <select id="incidents-kind" className="px-3 py-2 text-sm rounded-lg border bg-background" value={kind} onChange={(e) => setKind(e.target.value)}>
                <option value="">Tous</option>
                {(Object.keys(KIND_META) as IncidentKind[]).map((k) => <option key={k} value={k}>{KIND_META[k].label}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="incidents-hours" className="text-xs font-medium text-muted-foreground">Période</label>
              <select id="incidents-hours" className="px-3 py-2 text-sm rounded-lg border bg-background" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                <option value={24}>24 h</option>
                <option value={24 * 7}>7 jours</option>
                <option value={24 * 30}>30 jours</option>
              </select>
            </div>
            <Button size="sm" variant="outline" onClick={refresh} disabled={loading} className="ml-auto">
              {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              <span className="ml-1">Actualiser</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {loading && !data ? (
        <div className="flex justify-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>
      ) : incidents.length === 0 ? (
        <EmptyState icon={ShieldAlert} title="Aucun incident corrélé" description="Aucun motif d'attaque connu n'a été détecté sur la période. Élargis la période ou change de motif." />
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            {incidents.length} incident{incidents.length > 1 ? "s" : ""} · {data?.openCount ?? 0} ouvert{(data?.openCount ?? 0) > 1 ? "s" : ""} · {data?.eventCount ?? 0} événement{(data?.eventCount ?? 0) > 1 ? "s" : ""} analysé{(data?.eventCount ?? 0) > 1 ? "s" : ""}
            {data?.truncated ? " · limité aux 500 événements les plus récents" : ""}
          </p>
          <div className="space-y-4" role="region" aria-label="Incidents corrélés">
            {incidents.map((incident) => {
              const style = severityStyle(incident.severity)
              const meta = KIND_META[incident.kind]
              const Icon = meta.icon
              return (
                <Card key={incident.id} className={cn("border-l-4", incident.severity === "CRITICAL" ? "border-l-destructive" : "border-l-orange-500")}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <Icon className={cn("size-5 shrink-0 mt-0.5", style.text)} aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{meta.label}</p>
                          <p className="text-xs text-muted-foreground">
                            {incident.user?.email ?? incident.userId}
                            {incident.ipAddress ? ` · ${incident.ipAddress}` : ""}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {fmtDateTime(incident.startAt)} → {fmtTime(incident.endAt)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={cn("text-xs", style.badge)}>{style.label}</Badge>
                        <Badge variant="outline" className={cn("text-xs", incident.status === "open" ? "text-destructive border-destructive/30" : "text-muted-foreground")}>
                          {incident.status === "open" ? "Ouvert" : "Clos"}
                        </Badge>
                        <Badge variant="outline" className="text-xs">{incident.eventCount} événement{incident.eventCount > 1 ? "s" : ""}</Badge>
                        <Badge variant="outline" className={cn("text-xs", incident.acknowledgedCount > 0 && "text-success border-emerald-500/30")}>
                          {incident.acknowledgedCount}/{incident.eventCount} traité{incident.acknowledgedCount > 1 ? "s" : ""}
                        </Badge>
                      </div>
                    </div>

                    <ol className="relative space-y-2.5 before:absolute before:left-[3px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                      {incident.events.map((e) => {
                        const es = severityStyle(e.severity)
                        return (
                          <li key={e.id} className="relative pl-6">
                            <span className={cn("absolute left-0 top-1.5 size-[7px] rounded-full", es.dot)} aria-hidden="true" />
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                              <time dateTime={e.createdAt} className="font-mono text-muted-foreground">{fmtTime(e.createdAt)}</time>
                              <span className={cn("font-semibold", es.text)}>{e.type}</span>
                              {e.ipAddress && <span className="text-muted-foreground font-mono">{e.ipAddress}</span>}
                              {e.acknowledged ? (
                                <span className="inline-flex items-center gap-1 text-success"><CheckCircle2 className="size-3" /> traité</span>
                              ) : (
                                <button onClick={() => acknowledge(e)} className="text-muted-foreground hover:text-foreground underline underline-offset-2 cursor-pointer">
                                  Marquer
                                </button>
                              )}
                            </div>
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
