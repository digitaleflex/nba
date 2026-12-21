"use client"

import { useEffect, useState, useCallback } from "react"
import {
  Loader2, ShieldAlert, Ban, Globe, Play, Unlock, RotateCw, Search, AlertTriangle, RefreshCw, CheckCircle2, KeyRound, LogOut, Bell, Eye,
} from "lucide-react"
import { Card, CardContent, Button, EmptyState, DualRender, Page, PageHeader, cn } from "@nba/design-system"
import { toast } from "sonner"
import { useRouter } from "next/navigation"
import { StatCard } from "./ui"
import { ActionDropdown, type ActionItem } from "../components/action-dropdown"
import { UserSearchInput, type SearchUser } from "../components/user-search-input"
import { canSuspendUser } from "@nba/lib/security/suspend-guard"
import { FraudTimeline } from "./FraudTimeline"
import { FraudIncidents } from "./FraudIncidents"
import { FraudPlaybookHistory } from "./FraudPlaybookHistory"
import { FraudGeoMap } from "./FraudGeoMap"
import { useConfirm } from "@nba/components/confirm-dialog"
interface FraudSummary {
  highEvents: number
  failedLogins: number
  blockedDevices: number
  suspendedAccounts: number
  blockedIps: number
}

interface FraudEvent {
  id: string
  type: string
  severity: string
  userId: string
  ipAddress: string | null
  createdAt: string
  details: Record<string, unknown>
  user: { name: string; email: string } | null
}

interface BlockedIp { ip: string; ttl: number }
interface Playbook { id: string; name: string; severity: string; detectType: string; steps: number }

interface AuthAttempt {
  id: string
  email: string
  type: "LOGIN" | "SIGNUP"
  success: boolean
  reason: string | null
  ipAddress: string
  userAgent: string | null
  createdAt: string
  user: { name: string; email: string } | null
}

export function FraudTab() {
  const { confirm, node: confirmNode } = useConfirm()
  const [view, setView] = useState<"overview" | "timeline" | "incidents" | "playbooks" | "geo">("overview")

  const [summary, setSummary] = useState<FraudSummary | null>(null)
  const [events, setEvents] = useState<FraudEvent[]>([])
  const [ips, setIps] = useState<BlockedIp[]>([])
  const [playbooks, setPlaybooks] = useState<Playbook[]>([])
  const [attempts, setAttempts] = useState<AuthAttempt[]>([])
  const [loading, setLoading] = useState(true)
  const [suspendTarget, setSuspendTarget] = useState<SearchUser | null>(null)
  const [suspending, setSuspending] = useState(false)
  const [reactivateEmail, setReactivateEmail] = useState("")
  const [selectedPlaybook, setSelectedPlaybook] = useState("")
  const [playbookUserId, setPlaybookUserId] = useState("")
  const [searchEmail, setSearchEmail] = useState("")
  const [actedIds, setActedIds] = useState<Set<string>>(new Set())
  const router = useRouter()

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [abuseRes, eventsRes, ipsRes, playbookRes, attemptsRes] = await Promise.all([
        fetch("/api/admin/security/fraud/abuse"),
        fetch("/api/admin/security/fraud/events"),
        fetch("/api/admin/security/fraud/blocked-ips"),
        fetch("/api/admin/security/fraud/playbook"),
        fetch("/api/admin/security/fraud/auth-attempts"),
      ])
      if (abuseRes.ok) { const d = await abuseRes.json(); setSummary(d.summary) }
      if (eventsRes.ok) { const d = await eventsRes.json(); setEvents(d.events || []) }
      if (ipsRes.ok) { const d = await ipsRes.json(); setIps(d.ips || []) }
      if (playbookRes.ok) { const d = await playbookRes.json(); setPlaybooks(d.playbooks || []) }
      if (attemptsRes.ok) { const d = await attemptsRes.json(); setAttempts(d.attempts || []) }
    } catch { toast.error("Erreur de chargement des données de fraude. Réessayez.") }
    finally { setLoading(false) }
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh(); const id = setInterval(refresh, 30000); return () => clearInterval(id) }, [refresh])

  async function suspendUser() {
    if (!suspendTarget) return toast.error("Sélectionne un compte à suspendre.")
    const guard = canSuspendUser(suspendTarget.role?.name)
    if (!guard.allowed) return toast.error(guard.reason ?? "Suspension impossible.")
    confirm({
      title: "Suspendre ce compte ?",
      description: `${suspendTarget.email} sera déconnecté et ne pourra plus se connecter.`,
      confirmLabel: "Suspendre",
      onConfirm: async () => {
        setSuspending(true)
        try {
          const res = await fetch("/api/admin/security/fraud/suspend", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: suspendTarget.id }) })
          if (res.ok) {
            toast.success("Compte suspendu. Un email a été envoyé à l'utilisateur.")
            setSuspendTarget(null)
            refresh()
          } else {
            const d = await res.json().catch(() => ({}))
            toast.error(d.error || "Échec de la suspension. Vérifie que le compte n'est pas déjà suspendu.")
          }
        } catch {
          toast.error("Impossible de contacter le serveur. Réessayez.")
        } finally {
          setSuspending(false)
        }
      },
    })
  }

  async function reactivateUser(userId: string) {
    confirm({
      title: "Réactiver ce compte ?",
      description: "L'utilisateur pourra se reconnecter normalement.",
      confirmLabel: "Réactiver",
      onConfirm: async () => {
        const res = await fetch("/api/admin/security/fraud/reactivate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId }) })
          if (res.ok) { toast.success("Compte réactivé. L'utilisateur peut se reconnecter."); refresh() } else toast.error("Échec de la réactivation. Réessayez.")
        },
      })
  }

  async function unblockIp(ip: string) {
    confirm({
      title: `Débloquer l'adresse IP ${ip} ?`,
      description: "Elle pourra de nouveau accéder au site.",
      confirmLabel: "Débloquer",
      onConfirm: async () => {
        const res = await fetch("/api/admin/security/fraud/unblock-ip", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ip }) })
        if (res.ok) { toast.success("IP débloquée. L'accès est rétabli."); refresh() } else toast.error("Échec du déblocage. Réessayez.")
      },
    })
  }

  async function executePlaybook() {
    if (!playbookUserId || !selectedPlaybook) return toast.error("Sélectionnez un utilisateur et un protocole de sécurité.")
    confirm({
      title: `Appliquer le protocole « ${selectedPlaybook} » ?`,
      description: "Des restrictions automatiques seront appliquées à cet utilisateur.",
      confirmLabel: "Appliquer",
      onConfirm: async () => {
        const res = await fetch("/api/admin/security/fraud/playbook", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: playbookUserId, detectType: selectedPlaybook }) })
        if (res.ok) { toast.success("Protocole appliqué. Les restrictions sont en place."); refresh() } else toast.error("Échec du protocole. Réessayez.")
      },
    })
  }

  async function searchUserFn() {
    if (!searchEmail) return
    const res = await fetch(`/api/admin/members/search?email=${searchEmail}`)
    if (res.ok) { const d = await res.json(); setPlaybookUserId(d.id); toast.success(`Utilisateur trouvé : ${d.name}`) }
    else toast.error("Aucun compte trouvé avec cet email.")
  }

  // ---- Actions rapides contextualisées (#222) ----
  const markActed = (id: string) => setActedIds((prev) => new Set(prev).add(id))

  function runAction(
    e: FraudEvent,
    opts: {
      title: string
      description: string
      confirmLabel: string
      request: () => Promise<Response>
      success: string
      failure: string
    },
  ) {
    confirm({
      title: opts.title,
      description: opts.description,
      confirmLabel: opts.confirmLabel,
      onConfirm: async () => {
        try {
          const res = await opts.request()
          if (!res.ok) { toast.error(opts.failure); return }
          toast.success(opts.success)
          markActed(e.id)
          refresh()
        } catch {
          toast.error(opts.failure)
        }
      },
    })
  }

  function actionsFor(e: FraudEvent): ActionItem[] {
    const who = e.user?.email ?? e.userId
    const post = (url: string, body: unknown) => () =>
      fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

    const blockIp: ActionItem = {
      id: "block-ip",
      label: `Bloquer l'IP ${e.ipAddress}`,
      icon: <Globe className="size-3.5" />,
      onSelect: () => runAction(e, {
        title: "Bloquer cette adresse IP ?",
        description: `${e.ipAddress} ne pourra plus accéder au site pendant 1 h.`,
        confirmLabel: "Bloquer",
        request: post("/api/admin/security/fraud/blocked-ips", { ip: e.ipAddress, duration: 3600 }),
        success: "IP bloquée.",
        failure: "Échec du blocage de l'IP.",
      }),
    }
    const suspend: ActionItem = {
      id: "suspend",
      label: "Suspendre le compte",
      icon: <Ban className="size-3.5" />,
      destructive: true,
      onSelect: () => runAction(e, {
        title: "Suspendre ce compte ?",
        description: `${who} sera déconnecté et ne pourra plus se connecter.`,
        confirmLabel: "Suspendre",
        request: post("/api/admin/security/fraud/suspend", { userId: e.userId }),
        success: "Compte suspendu.",
        failure: "Échec de la suspension.",
      }),
    }
    const force2fa: ActionItem = {
      id: "force-2fa",
      label: "Forcer la 2FA",
      icon: <KeyRound className="size-3.5" />,
      onSelect: () => runAction(e, {
        title: "Imposer la double authentification ?",
        description: `${who} devra configurer la 2FA à sa prochaine connexion.`,
        confirmLabel: "Imposer",
        request: post("/api/admin/security/fraud/force-2fa", { userId: e.userId }),
        success: "2FA imposée.",
        failure: "Échec de l'imposition de la 2FA.",
      }),
    }
    const revoke: ActionItem = {
      id: "revoke-sessions",
      label: "Révoquer les sessions",
      icon: <LogOut className="size-3.5" />,
      destructive: true,
      onSelect: () => runAction(e, {
        title: "Révoquer toutes les sessions ?",
        description: `${who} sera déconnecté de tous ses appareils.`,
        confirmLabel: "Révoquer",
        request: post("/api/admin/members/revoke-sessions", { userId: e.userId }),
        success: "Sessions révoquées.",
        failure: "Échec de la révocation.",
      }),
    }
    const notify: ActionItem = {
      id: "notify",
      label: "Notifier l'utilisateur",
      icon: <Bell className="size-3.5" />,
      onSelect: () => runAction(e, {
        title: "Envoyer une alerte de sécurité ?",
        description: `${who} recevra une notification (application, e-mail, push).`,
        confirmLabel: "Envoyer",
        request: post("/api/admin/notifications", {
          userId: e.userId,
          title: "Alerte de sécurité",
          content: "Une activité suspecte a été détectée sur votre compte. Si ce n'est pas vous, changez votre mot de passe et contactez le support.",
        }),
        success: "Alerte envoyée.",
        failure: "Échec de l'envoi de l'alerte.",
      }),
    }
    const profile: ActionItem = {
      id: "profile",
      label: "Voir le profil",
      icon: <Eye className="size-3.5" />,
      onSelect: () => router.push(`/admin?tab=membres&search=${encodeURIComponent(e.user?.email ?? "")}`),
    }

    switch (e.type) {
      case "LOGIN_FAILED":
        return [e.ipAddress ? blockIp : null, suspend, profile].filter(Boolean) as ActionItem[]
      case "DEVICE_SUSPICIOUS":
        return [force2fa, revoke, profile]
      case "SESSION_HIJACK_DETECTED":
        return [revoke, force2fa, profile]
      case "IMPOSSIBLE_TRAVEL_DETECTED":
        return [revoke, notify, profile]
      default:
        return [profile, e.ipAddress ? blockIp : null, force2fa].filter(Boolean) as ActionItem[]
    }
  }

  if (loading && !summary) return <div className="flex items-center justify-center py-20"><Loader2 className="size-6 animate-spin" /></div>

  const header = (
    <PageHeader
      title="Anti-Fraude"
      description="Lutte contre la fraude et les abus"
      actions={
        <Button variant="outline" size="sm" onClick={refresh} className="shrink-0"><RotateCw className="size-4 mr-1" /> Actualiser</Button>
      }
    />
  )

  const views = (
    <div className="flex flex-wrap gap-1 border-b" aria-label="Vues anti-fraude">
      {([["overview", "Vue générale"], ["timeline", "Timeline"], ["incidents", "Incidents corrélés"], ["playbooks", "Playbooks"], ["geo", "Carte"]] as const).map(([id, label]) => (
        <button
          key={id}
          aria-pressed={view === id}
          onClick={() => setView(id)}
          className={cn("px-4 py-2 text-xs rounded-t-lg border-b-2 transition-colors cursor-pointer", view === id ? "border-primary text-primary font-semibold" : "border-transparent text-muted-foreground hover:text-foreground")}
        >
          {label}
        </button>
      ))}
    </div>
  )

  if (view === "timeline") {
    return (
      // -mx compense le padding du main parent (admin/page) : même géométrie, gabarit uniforme.
      <Page gap={6} className="-mx-4 sm:-mx-6 lg:-mx-8">
        {confirmNode}
        {header}
        {views}
        <FraudTimeline />
      </Page>
    )
  }

  if (view === "incidents") {
    return (
      // -mx compense le padding du main parent (admin/page) : même géométrie, gabarit uniforme.
      <Page gap={6} className="-mx-4 sm:-mx-6 lg:-mx-8">
        {confirmNode}
        {header}
        {views}
        <FraudIncidents />
      </Page>
    )
  }

  if (view === "playbooks") {
    return (
      // -mx compense le padding du main parent (admin/page) : même géométrie, gabarit uniforme.
      <Page gap={6} className="-mx-4 sm:-mx-6 lg:-mx-8">
        {confirmNode}
        {header}
        {views}
        <FraudPlaybookHistory />
      </Page>
    )
  }

  if (view === "geo") {
    return (
      // -mx compense le padding du main parent (admin/page) : même géométrie, gabarit uniforme.
      <Page gap={6} className="-mx-4 sm:-mx-6 lg:-mx-8">
        {confirmNode}
        {header}
        {views}
        <FraudGeoMap />
      </Page>
    )
  }

  return (
    // -mx compense le padding du main parent (admin/page) : même géométrie, gabarit uniforme.
    <Page gap={6} className="-mx-4 sm:-mx-6 lg:-mx-8">
      {confirmNode}
      {header}
      {views}

      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard icon={ShieldAlert} label="Alertes critiques" value={summary?.highEvents ?? 0} tone="destructive" className="stagger-1" />
        <StatCard icon={AlertTriangle} label="Connexions échouées" value={summary?.failedLogins ?? 0} tone="warning" className="stagger-2" />
        <StatCard icon={Globe} label="IPs bloquées" value={summary?.blockedIps ?? 0} className="stagger-3" />
        <StatCard icon={Ban} label="Comptes suspendus" value={summary?.suspendedAccounts ?? 0} tone="destructive" className="stagger-4" />
        <StatCard icon={Ban} label="Appareils bloqués" value={summary?.blockedDevices ?? 0} tone="warning" className="stagger-5" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card><CardContent className="p-6 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Suspendre un compte</h3>
          <UserSearchInput onSelect={setSuspendTarget} />
          {suspendTarget && (() => {
            const guard = canSuspendUser(suspendTarget.role?.name)
            return (
              <div className="rounded-lg border bg-muted/20 p-3 space-y-1 text-xs">
                <p className="font-semibold">{suspendTarget.name}</p>
                <p className="text-muted-foreground">{suspendTarget.email}</p>
                <p className="text-muted-foreground">
                  Rôle : {suspendTarget.role?.name ?? "—"} · Statut : {suspendTarget.suspendedAt ? "Suspendu" : suspendTarget.isActive ? "Actif" : "Inactif"}
                </p>
                {guard.allowed ? (
                  <p className="text-amber-600">Cette action déconnectera l&apos;utilisateur et empêchera toute reconnexion.</p>
                ) : (
                  <p className="text-destructive flex items-center gap-1"><AlertTriangle className="size-3" /> {guard.reason}</p>
                )}
              </div>
            )
          })()}
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="destructive"
              onClick={suspendUser}
              disabled={!suspendTarget || !canSuspendUser(suspendTarget.role?.name).allowed || suspending}
            >
              {suspending && <Loader2 className="size-4 animate-spin" />}
              Suspendre
            </Button>
          </div>
        </CardContent></Card>

        <Card><CardContent className="p-6 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Réactiver un compte</h3>
          <div className="flex gap-2">
            <input className="flex-1 px-3 py-2 text-sm rounded-lg border bg-background" placeholder="Email" value={reactivateEmail} onChange={e => setReactivateEmail(e.target.value)} />
            <Button size="sm" variant="default" onClick={async () => {
              if (!reactivateEmail) return toast.error("Email requis")
              const search = await fetch(`/api/admin/members/search?email=${reactivateEmail}`)
              if (!search.ok) return toast.error("Utilisateur introuvable")
              const { id } = await search.json()
              await reactivateUser(id)
              setReactivateEmail("")
            }}><RefreshCw className="size-4 mr-1" /> Reactiver</Button>
          </div>
        </CardContent></Card>

        <Card><CardContent className="p-6 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Appliquer un protocole de sécurité</h3>
          <div className="flex gap-2">
            <input className="flex-1 px-3 py-2 text-sm rounded-lg border bg-background" placeholder="Email" value={searchEmail} onChange={e => setSearchEmail(e.target.value)} />
            <Button size="sm" variant="outline" onClick={searchUserFn} aria-label="Rechercher"><Search className="size-4" /></Button>
          </div>
          <div className="flex gap-2">
            <select aria-label="Playbook" className="flex-1 px-3 py-2 text-sm rounded-lg border bg-background" value={selectedPlaybook} onChange={e => setSelectedPlaybook(e.target.value)}>
              <option value="">Playbook...</option>
              {playbooks.map(p => <option key={p.id} value={p.detectType}>{p.name} ({p.severity})</option>)}
            </select>
            <Button size="sm" onClick={executePlaybook} aria-label="Exécuter"><Play className="size-4" /></Button>
          </div>
        </CardContent></Card>
      </div>

      <Card><CardContent className="p-6 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Evenements recents (HAUT/CRITIQUE)</h3>
        <DualRender
          desktop={
            <div className="overflow-x-auto" role="region" aria-label="Événements récents de fraude" tabIndex={0}>
              <table className="admin-table w-full min-w-[680px] text-xs text-left">
            <thead><tr className="border-b text-muted-foreground uppercase tracking-wider text-xs">
              <th className="px-3 py-2">Date</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Severite</th><th className="px-3 py-2">Utilisateur</th><th className="px-3 py-2">IP</th><th className="px-3 py-2 text-right">Action</th>
            </tr></thead>
            <tbody className="divide-y">
              {events.slice(0, 20).map(e => {
                const acknowledged = !!(e.details as any)?.acknowledgedAt
                return (
                <tr key={e.id} className={cn("hover:bg-accent/30", (acknowledged || actedIds.has(e.id)) ? "opacity-60" : "", e.severity === "CRITICAL" && !acknowledged && "alert-pulse")}>
                  <td className="px-3 py-2 text-muted-foreground">{new Date(e.createdAt).toLocaleString("fr-FR")}</td>
                  <td className="px-3 py-2 font-medium">{e.type}</td>
                  <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded text-xs font-bold ${e.severity === "CRITICAL" ? "bg-destructive/10 text-destructive" : "bg-orange-100 text-orange-700"}`}>{e.severity}</span></td>
                  <td className="px-3 py-2">{e.user ? `${e.user.email}` : "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground font-mono text-xs">{e.ipAddress || "—"}</td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex items-center justify-end gap-2">
                      {acknowledged ? (
                        <CheckCircle2 className="size-4 text-success" />
                      ) : (
                        <button
                          onClick={async () => {
                            await fetch(`/api/admin/security/events/${e.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ acknowledged: true }),
                            })
                            refresh()
                          }}
                          className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2 cursor-pointer"
                        >
                          Marquer
                        </button>
                      )}
                      <ActionDropdown actions={actionsFor(e)} label={`Actions pour ${e.type}`} />
                    </div>
                  </td>
                </tr>
              )})}
            </tbody>
              </table>
              {events.length === 0 && <EmptyState icon={ShieldAlert} title="Aucun événement récent" description="Aucun événement à haute sévérité détecté." />}
            </div>
          }
          mobile={
            <div className="space-y-3 md:hidden">
              {events.length === 0 ? (
                <EmptyState icon={ShieldAlert} title="Aucun événement récent" description="Aucun événement à haute sévérité détecté." />
              ) : (
                events.slice(0, 20).map((e) => {
                  const acknowledged = !!(e.details as any)?.acknowledgedAt
                  return (
                    <Card key={e.id} className={cn("border-border/60 bg-card", (acknowledged || actedIds.has(e.id)) && "opacity-60")}>
                      <CardContent className="p-4 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold break-words">{e.type}</p>
                          <span className={`px-2 py-0.5 rounded text-xs font-bold shrink-0 ${e.severity === "CRITICAL" ? "bg-destructive/10 text-destructive" : "bg-orange-100 text-orange-700"}`}>{e.severity}</span>
                        </div>
                        <div className="text-xs text-muted-foreground space-y-0.5">
                          <p>{new Date(e.createdAt).toLocaleString("fr-FR")}</p>
                          <p className="truncate">{e.user ? e.user.email : "—"}{e.ipAddress ? ` · ${e.ipAddress}` : ""}</p>
                        </div>
                        {acknowledged ? (
                          <p className="flex items-center gap-1.5 text-xs text-success"><CheckCircle2 className="size-4" /> Traité</p>
                        ) : (
                          <Button
                            variant="outline"
                            className="w-full min-h-[44px] text-sm"
                            onClick={async () => {
                              await fetch(`/api/admin/security/events/${e.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ acknowledged: true }),
                              })
                              refresh()
                            }}
                          >
                            Marquer comme traité
                          </Button>
                        )}
                        <div className="flex justify-end">
                          <ActionDropdown actions={actionsFor(e)} label={`Actions pour ${e.type}`} />
                        </div>
                      </CardContent>
                    </Card>
                  )
                })
              )}
            </div>
          }
        />
      </CardContent></Card>

      <Card><CardContent className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Tentatives d&apos;authentification récentes (connexion + inscription)</h3>
          <span className="text-xs text-muted-foreground">{attempts.length} affichées / 100 max</span>
        </div>
        <div className="overflow-x-auto" role="region" aria-label="Tentatives d'authentification" tabIndex={0}>
          <table className="admin-table w-full min-w-[680px] text-xs text-left">
            <thead><tr className="border-b text-muted-foreground uppercase tracking-wider text-xs">
              <th className="px-3 py-2">Date</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Statut</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Raison</th><th className="px-3 py-2">IP</th>
            </tr></thead>
            <tbody className="divide-y">
              {attempts.map(a => (
                <tr key={a.id} className="hover:bg-accent/30">
                  <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{new Date(a.createdAt).toLocaleString("fr-FR")}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${a.type === "SIGNUP" ? "bg-primary/10 text-primary" : "bg-gray-100 text-gray-700"}`}>
                      {a.type === "SIGNUP" ? "Inscription" : "Connexion"}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded text-xs font-bold ${a.success ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                      {a.success ? "Succès" : "Échec"}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono">{a.email}</td>
                  <td className="px-3 py-2 text-muted-foreground max-w-[220px] truncate" title={a.reason ?? ""}>{a.reason || "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground font-mono text-xs">{a.ipAddress || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {attempts.length === 0 && <EmptyState icon={ShieldAlert} title="Aucune tentative récente" description="Les tentatives de connexion et d'inscription (succès et échecs) apparaîtront ici." />}
        </div>
      </CardContent></Card>

      <Card><CardContent className="p-6 space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">IPs bloquées ({ips.length})</h3>
        {ips.length === 0 ? <EmptyState icon={Globe} title="Aucune IP bloquée" description="Toutes les adresses IP sont autorisées." /> : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {ips.map(({ ip }) => (
              <div key={ip} className="flex items-center justify-between p-2 rounded-lg bg-accent/20 text-xs">
                <span className="font-mono">{ip}</span>
                <button onClick={() => unblockIp(ip)} className="p-1 rounded-md hover:bg-accent cursor-pointer" aria-label="Débloquer"><Unlock className="size-3" /></button>
              </div>
            ))}
          </div>
        )}
      </CardContent></Card>
    </Page>
  )
}

