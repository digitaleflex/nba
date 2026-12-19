"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Card,
  CardContent,
  Badge,
  Button,
  EmptyState,
  cn,
} from "@nba/design-system"
import { CheckCircle2, Clock, Loader2, RefreshCw, Search, ShieldAlert, X } from "lucide-react"
import { toast } from "sonner"
import type { Incident, TimelineEvent } from "@nba/lib/security/incident-timeline"

const SEVERITY_STYLE: Record<string, { label: string; dot: string; text: string; badge: string }> = {
  CRITICAL: { label: "Critique", dot: "bg-destructive", text: "text-destructive", badge: "text-destructive border-destructive/30" },
  HIGH: { label: "Élevée", dot: "bg-orange-500", text: "text-orange-600", badge: "text-orange-600 border-orange-500/30" },
  WARNING: { label: "Moyenne", dot: "bg-amber-500", text: "text-amber-600", badge: "text-amber-600 border-amber-500/30" },
  INFO: { label: "Info", dot: "bg-success", text: "text-success", badge: "text-success border-emerald-500/30" },
}

function severityStyle(severity: string) {
  return SEVERITY_STYLE[severity] ?? SEVERITY_STYLE.INFO
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
}

interface TimelineResponse {
  incidents: Incident[]
  eventCount: number
  truncated: boolean
  windowMinutes: number
  hours: number
  types: string[]
}

export function FraudTimeline() {
  const [data, setData] = useState<TimelineResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [email, setEmail] = useState("")
  const [userId, setUserId] = useState("")
  const [userLabel, setUserLabel] = useState("")
  const [severity, setSeverity] = useState("")
  const [type, setType] = useState("")
  const [hours, setHours] = useState(24 * 7)

  const query = useMemo(() => {
    const p = new URLSearchParams({ hours: String(hours) })
    if (userId) p.set("userId", userId)
    if (severity) p.set("severity", severity)
    if (type) p.set("type", type)
    return p.toString()
  }, [hours, userId, severity, type])

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/security/fraud/timeline?${query}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData(await res.json())
      setError(null)
    } catch {
      setError("Erreur de chargement de la timeline. Réessaie.")
    } finally {
      setLoading(false)
    }
  }, [query])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh(); const id = setInterval(refresh, 30000); return () => clearInterval(id) }, [refresh])

  async function searchUser() {
    if (!email.trim()) return
    const res = await fetch(`/api/admin/members/search?email=${encodeURIComponent(email.trim())}`)
    if (!res.ok) {
      toast.error("Aucun compte trouvé avec cet email.")
      return
    }
    const d = await res.json()
    setUserId(d.id)
    setUserLabel(d.email || email.trim())
  }

  function clearUser() {
    setUserId("")
    setUserLabel("")
    setEmail("")
  }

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
  const typeOptions = data?.types ?? []
  const activeFilters = [userLabel && `Utilisateur : ${userLabel}`, severity && `Sévérité : ${severityStyle(severity).label}`, type && `Type : ${type}`].filter(Boolean)

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[200px] space-y-1">
              <label htmlFor="timeline-email" className="text-xs font-medium text-muted-foreground">Utilisateur</label>
              <div className="flex gap-2">
                <input
                  id="timeline-email"
                  className="flex-1 px-3 py-2 text-sm rounded-lg border bg-background"
                  placeholder="Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") searchUser() }}
                />
                <Button size="sm" variant="outline" onClick={searchUser} aria-label="Rechercher l'utilisateur">
                  <Search className="size-4" />
                </Button>
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="timeline-severity" className="text-xs font-medium text-muted-foreground">Sévérité</label>
              <select id="timeline-severity" className="px-3 py-2 text-sm rounded-lg border bg-background" value={severity} onChange={(e) => setSeverity(e.target.value)}>
                <option value="">Toutes</option>
                {["CRITICAL", "HIGH", "WARNING", "INFO"].map((s) => <option key={s} value={s}>{severityStyle(s).label}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="timeline-type" className="text-xs font-medium text-muted-foreground">Type</label>
              <select id="timeline-type" className="px-3 py-2 text-sm rounded-lg border bg-background max-w-[220px]" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Tous</option>
                {(type && !typeOptions.includes(type) ? [type, ...typeOptions] : typeOptions).map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="timeline-hours" className="text-xs font-medium text-muted-foreground">Période</label>
              <select id="timeline-hours" className="px-3 py-2 text-sm rounded-lg border bg-background" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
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

          {activeFilters.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeFilters.map((f) => <Badge key={f} variant="outline" className="text-xs">{f}</Badge>)}
              {userId && (
                <button onClick={clearUser} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-0.5 cursor-pointer">
                  <X className="size-3" /> effacer l&apos;utilisateur
                </button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {loading && !data ? (
        <div className="flex justify-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>
      ) : incidents.length === 0 ? (
        <EmptyState icon={ShieldAlert} title="Aucun incident sur la période" description="Aucun événement de sécurité ne correspond aux filtres. Élargis la période ou efface les filtres." />
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">
            {incidents.length} incident{incidents.length > 1 ? "s" : ""} · {data?.eventCount ?? 0} événement{(data?.eventCount ?? 0) > 1 ? "s" : ""} · regroupement par {data?.windowMinutes ?? 30} min d&apos;inactivité
            {data?.truncated ? " · affichage limité aux 500 événements les plus récents" : ""}
          </p>
          <div className="space-y-4" role="region" aria-label="Timeline d'incidents">
            {incidents.map((incident) => {
              const style = severityStyle(incident.maxSeverity)
              return (
                <Card key={incident.id} className={cn("border-l-4", incident.maxSeverity === "CRITICAL" ? "border-l-destructive" : incident.maxSeverity === "HIGH" ? "border-l-orange-500" : incident.maxSeverity === "WARNING" ? "border-l-amber-500" : "border-l-emerald-500")}>
                  <CardContent className="p-4 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold break-words">
                          {incident.user?.email ?? incident.user?.name ?? incident.userId}
                        </p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="size-3" />
                          {fmtDateTime(incident.startAt)} → {fmtTime(incident.endAt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className={cn("text-xs", style.badge)}>{style.label}</Badge>
                        <Badge variant="outline" className="text-xs">{incident.eventCount} événement{incident.eventCount > 1 ? "s" : ""}</Badge>
                        {incident.maxRiskScore > 0 && <Badge variant="outline" className="text-xs">score {incident.maxRiskScore}</Badge>}
                      </div>
                    </div>

                    {incident.ipAddresses.length > 0 && (
                      <p className="text-xs text-muted-foreground font-mono">
                        IP : {incident.ipAddresses.join(", ")}
                      </p>
                    )}

                    <ol className="relative space-y-3 before:absolute before:left-[3px] before:top-2 before:bottom-2 before:w-px before:bg-border">
                      {incident.events.map((e) => {
                        const es = severityStyle(e.severity)
                        return (
                          <li key={e.id} className="relative pl-6">
                            <span className={cn("absolute left-0 top-1.5 size-[7px] rounded-full", es.dot)} aria-hidden="true" />
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                              <time dateTime={e.createdAt} className="font-mono text-muted-foreground">{fmtTime(e.createdAt)}</time>
                              <span className={cn("font-semibold", es.text)}>{e.type}</span>
                              {e.ipAddress && <span className="text-muted-foreground font-mono">{e.ipAddress}</span>}
                              {e.riskScore > 0 && <span className="text-muted-foreground">score {e.riskScore}</span>}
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
