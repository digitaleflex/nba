"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Card, CardContent, Badge, Button, EmptyState, Page, PageHeader, cn } from "@nba/design-system"
import { useConfirm } from "@nba/components/confirm-dialog"
import { toast } from "sonner"
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Globe,
  History,
  KeyRound,
  Loader2,
  LogOut,
  MonitorSmartphone,
  ShieldCheck,
  Trash2,
} from "lucide-react"

interface Summary {
  riskScore: number
  riskLevel: string
  activeSessions: number
  suspiciousEvents24h: number
  lastCheckAt: string | null
}

interface Session {
  id: string
  createdAt: string
  updatedAt: string
  expiresAt: string
  ipAddress: string | null
  country: string | null
  city: string | null
  riskLevel: string | null
  riskScore: number | null
  isHighRisk: boolean
  device: { name: string | null; browser: string | null; os: string | null; deviceType: string | null } | null
}

interface SessionsResponse {
  sessions: Session[]
  activeCount: number
  maxSessions: number
  currentSessionId?: string
}

interface Device {
  id: string
  name: string | null
  lastSeenAt: string
  trusted: boolean
  ipAddress: string | null
}

interface SecurityEvent {
  id: string
  type: string
  severity: string
  ipAddress: string | null
  createdAt: string
}

const EVENT_LABELS: Record<string, string> = {
  LOGIN_SUCCESS: "Connexion réussie",
  LOGIN_FAILED: "Échec de connexion",
  LOGIN_NEW_DEVICE: "Nouvel appareil",
  LOGIN_NEW_LOCATION: "Nouveau pays",
  LOGIN_SUSPICIOUS_IP: "IP suspecte",
  LOGOUT: "Déconnexion",
  SESSION_REVOKED: "Session révoquée",
  SESSION_HIJACK_DETECTED: "Détournement de session",
  TWOFA_ENABLED: "2FA activée",
  TWOFA_DISABLED: "2FA désactivée",
  PASSWORD_CHANGED: "Mot de passe modifié",
  IMPOSSIBLE_TRAVEL_DETECTED: "Voyage impossible",
  DEVICE_REGISTERED: "Appareil enregistré",
  DEVICE_BLOCKED: "Appareil bloqué",
}

function eventLabel(type: string) {
  return EVENT_LABELS[type] ?? type
}

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—"
  return new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

function location(s: { city?: string | null; country?: string | null; ipAddress?: string | null }) {
  const place = [s.city, s.country].filter(Boolean).join(", ")
  if (place && s.ipAddress) return `${place} · ${s.ipAddress}`
  return place || s.ipAddress || "Localisation inconnue"
}

export default function SecurityPage() {
  const { confirm, node } = useConfirm()
  const [summary, setSummary] = useState<Summary | null>(null)
  const [sessions, setSessions] = useState<SessionsResponse | null>(null)
  const [devices, setDevices] = useState<Device[]>([])
  const [events, setEvents] = useState<SecurityEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [sumRes, sesRes, devRes, evtRes] = await Promise.all([
        fetch("/api/dashboard/security/summary"),
        fetch("/api/dashboard/sessions"),
        fetch("/api/dashboard/devices"),
        fetch("/api/dashboard/security/events?limit=30"),
      ])
      if (sumRes.ok) setSummary(await sumRes.json())
      if (sesRes.ok) setSessions(await sesRes.json())
      if (devRes.ok) { const d = await devRes.json(); setDevices(Array.isArray(d) ? d : []) }
      if (evtRes.ok) { const d = await evtRes.json(); setEvents(d.events ?? []) }
    } catch {
      toast.error("Impossible de charger les données de sécurité.")
    } finally {
      setLoading(false)
    }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  function revokeSession(s: Session) {
    confirm({
      title: "Déconnecter cette session ?",
      description: `${s.device?.name ?? "Cet appareil"} (${location(s)}) sera déconnecté immédiatement.`,
      confirmLabel: "Déconnecter",
      onConfirm: async () => {
        setBusy(s.id)
        try {
          const res = await fetch("/api/dashboard/sessions", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: s.id }),
          })
          if (res.ok) { toast.success("Session déconnectée."); load() } else toast.error("Échec de la déconnexion.")
        } finally { setBusy(null) }
      },
    })
  }

  function removeDevice(d: Device) {
    confirm({
      title: "Retirer cet appareil ?",
      description: `${d.name ?? "Cet appareil"} ne sera plus reconnu comme appareil de confiance.`,
      confirmLabel: "Retirer",
      onConfirm: async () => {
        setBusy(d.id)
        try {
          const res = await fetch("/api/dashboard/devices", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ deviceId: d.id }),
          })
          if (res.ok) { toast.success("Appareil retiré."); load() } else toast.error("Échec du retrait.")
        } finally { setBusy(null) }
      },
    })
  }

  const suspicious = (summary?.suspiciousEvents24h ?? 0) > 0
  const riskHigh = (summary?.riskScore ?? 0) >= 40

  if (loading && !summary) {
    return <div className="flex items-center justify-center py-24"><Loader2 className="size-6 animate-spin text-primary" /></div>
  }

  return (
    <Page gap={6} maxWidth="4xl">
      {node}
      <PageHeader
        title="Sécurité de mon compte"
        description="Tes sessions, appareils et connexions récentes, en un seul endroit."
        actions={
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Clock className="size-4" />}
            <span className="ml-1">Actualiser</span>
          </Button>
        }
      />

      <Card className={cn("border", suspicious || riskHigh ? "border-amber-500/40 bg-amber-500/5" : "border-emerald-500/30 bg-emerald-500/5")}>
        <CardContent className="p-5 flex items-start gap-3">
          {suspicious || riskHigh ? (
            <AlertTriangle className="size-6 shrink-0 text-amber-600" aria-hidden="true" />
          ) : (
            <ShieldCheck className="size-6 shrink-0 text-success" aria-hidden="true" />
          )}
          <div className="space-y-1">
            <p className="text-sm font-semibold">
              {suspicious
                ? `${summary?.suspiciousEvents24h} événement(s) à surveiller sur les dernières 24 h`
                : riskHigh
                  ? "Activité inhabituelle détectée, mais ton compte est protégé"
                  : "Aucune activité suspecte détectée"}
            </p>
            <p className="text-xs text-muted-foreground">
              Votre compte est surveillé 24/7 · risque {summary?.riskLevel ?? "faible"} ·{" "}
              {summary?.activeSessions ?? 0} session(s) active(s) · dernière vérification : {fmtDate(summary?.lastCheckAt)}
            </p>
            <p className="text-xs text-muted-foreground">
              Un e-mail t&apos;est envoyé à chaque nouvelle connexion. Si tu ne reconnais pas une session ou un appareil, déconnecte-le et change ton mot de passe.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <MonitorSmartphone className="size-4" /> Sessions actives
            {sessions && <span className="font-normal normal-case">({sessions.activeCount}/{sessions.maxSessions})</span>}
          </h2>
          {!sessions || sessions.sessions.length === 0 ? (
            <EmptyState icon={KeyRound} title="Aucune session active" description="Tes connexions apparaîtront ici." />
          ) : (
            <ul className="divide-y">
              {sessions.sessions.map((s) => {
                const current = s.id === sessions.currentSessionId
                return (
                  <li key={s.id} className="py-3 flex flex-wrap items-center gap-3 text-xs">
                    <MonitorSmartphone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium flex items-center gap-2">
                        {s.device?.name ?? "Appareil inconnu"}
                        {current && <Badge variant="outline" className="text-xs">Session actuelle</Badge>}
                        {s.isHighRisk && <Badge variant="outline" className="text-xs text-amber-600 border-amber-500/30">À risque</Badge>}
                      </p>
                      <p className="text-muted-foreground">
                        {[s.device?.browser, s.device?.os].filter(Boolean).join(" · ") || "Navigateur inconnu"} · {location(s)}
                      </p>
                      <p className="text-muted-foreground">Dernière activité : {fmtDate(s.updatedAt)}</p>
                    </div>
                    {!current && (
                      <Button variant="outline" size="sm" onClick={() => revokeSession(s)} disabled={busy === s.id}>
                        {busy === s.id ? <Loader2 className="size-4 animate-spin" /> : <LogOut className="size-4" />}
                        <span className="ml-1">Déconnecter</span>
                      </Button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
              <ShieldCheck className="size-4" /> Appareils de confiance
            </h2>
            <Link href="/dashboard/devices" className="text-xs text-primary hover:underline">Gérer tous les appareils →</Link>
          </div>
          {devices.length === 0 ? (
            <EmptyState icon={MonitorSmartphone} title="Aucun appareil enregistré" description="Tes appareils de confiance apparaîtront ici." />
          ) : (
            <ul className="divide-y">
              {devices.slice(0, 6).map((d) => (
                <li key={d.id} className="py-3 flex flex-wrap items-center gap-3 text-xs">
                  <MonitorSmartphone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium flex items-center gap-2">
                      {d.name ?? "Appareil sans nom"}
                      <Badge variant="outline" className={cn("text-xs", d.trusted ? "text-success border-emerald-500/30" : "text-muted-foreground")}>
                        {d.trusted ? "De confiance" : "Non vérifié"}
                      </Badge>
                    </p>
                    <p className="text-muted-foreground">Vu {fmtDate(d.lastSeenAt)} · {d.ipAddress ?? "IP inconnue"}</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => removeDevice(d)} disabled={busy === d.id} aria-label={`Retirer ${d.name ?? "cet appareil"}`}>
                    {busy === d.id ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-5 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
            <History className="size-4" /> Historique des connexions et événements
          </h2>
          {events.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="Aucune activité suspecte" description="Aucun événement de sécurité récent sur ton compte." />
          ) : (
            <ul className="divide-y">
              {events.map((e) => {
                const serious = e.severity === "HIGH" || e.severity === "CRITICAL"
                return (
                  <li key={e.id} className="py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <Clock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="text-muted-foreground w-40 shrink-0">{fmtDate(e.createdAt)}</span>
                    <span className={cn("font-medium", serious ? "text-destructive" : "text-foreground")}>{eventLabel(e.type)}</span>
                    {e.ipAddress && (
                      <span className="text-muted-foreground flex items-center gap-1"><Globe className="size-3" aria-hidden="true" /> {e.ipAddress}</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </Page>
  )
}
