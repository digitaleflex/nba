"use client"

import { useEffect, useState, useCallback, Suspense, useRef } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import dynamic from "next/dynamic"
import { Loader2 } from "lucide-react"
import { Card, cn, EmptyState } from "@nba/design-system"
import { toast } from "sonner"
import { useAdminRole } from "./role-context"
import { Settings } from "lucide-react"

import { DashboardTab } from "./features/DashboardTab"
import { RequestsTab } from "./features/RequestsTab"
import { SignalsTab } from "./features/SignalsTab"
import { KycTab } from "./features/KycTab"
import { BrokerTab } from "./features/BrokerTab"

import { RevenueTab } from "./features/RevenueTab"
import { AnalyticsTab } from "./features/AnalyticsTab"
import { SecurityTab } from "./features/SecurityTab"
import { FraudTab } from "./features/FraudTab"
import { EmailsTab } from "./features/EmailsTab"
import { SettingsTab } from "./features/SettingsTab"

import { BugsTab } from "./features/BugsTab"
import { MembresTab } from "./features/MembresTab"
import { NotificationsTab } from "./features/NotificationsTab"
import { ModerationTab } from "./features/ModerationTab"
import { DevicesTab } from "./features/DevicesTab"
import { CronsTab } from "./features/CronsTab"
import { FraudStatusIndicator } from "./components/fraud-status-indicator"

import { OpenPanelArgs, RegisterRefetch } from "./features/types"
import { getTabLabel } from "./admin-context"
import { getSidebarSections } from "@nba/config/navigation"

const AdminContextPanel = dynamic(
  () => import("./components/admin-context-panel").then((mod) => mod.AdminContextPanel),
  { ssr: false }
)

// Cache client léger pour éviter les refetch redondants entre onglets admin.
const adminCache = new Map<string, { time: number; data: unknown }>()

async function cachedGet(url: string, ttlMs = 60000): Promise<{ ok: boolean; data: any }> {
  const hit = adminCache.get(url)
  if (hit && Date.now() - hit.time < ttlMs) {
    return { ok: true, data: hit.data }
  }
  const res = await fetch(url)
  if (!res.ok) {
    // On ne remonte que le message user-friendly ('error') renvoyé par l'API,
    // jamais le corps brut (évite toute fuite de données techniques).
    let errMsg: string | null = null
    try {
      const body = (await res.json()) as { error?: string }
      errMsg = body?.error ?? null
    } catch {
      // corps non-JSON : on garde null
    }
    return { ok: false, data: errMsg ? { error: errMsg } : null }
  }
  const data = await res.json()
  adminCache.set(url, { time: Date.now(), data })
  return { ok: true, data }
}

function invalidateAdminCache() {
  adminCache.clear()
}

export default function AdminPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center py-20 text-muted-foreground" role="status" aria-label="Chargement de la console admin">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    }>
      <AdminConsoleContent />
    </Suspense>
  )
}

function LockedMessage({ title, desc }: { title: string; desc: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center space-y-3">
      <div className="size-12 rounded-full bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
        <Settings className="size-6 text-amber-400" />
      </div>
      <h2 className="text-lg font-bold text-foreground">{title}</h2>
      <p className="text-sm text-muted-foreground max-w-sm">{desc}</p>
    </div>
  )
}

function AdminConsoleContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const rawTab = searchParams.get("tab") || "dashboard"
  // Alias temporaire issu de la fusion Membres+Comptes (#373) : ?tab=users redirige vers ?tab=membres.
  const activeTab = rawTab === "users" ? "membres" : rawTab
  const { isSuperAdmin } = useAdminRole()
  const adminSections = getSidebarSections("admin", isSuperAdmin ? "SUPER_ADMIN" : "ADMIN")
  const SYSTEM_TABS = ["settings", "crons"]

  // Alias ?tab=users → ?tab=membres (fusion #373) : remplace l'URL sans 404.
  useEffect(() => {
    if (rawTab === "users") {
      const next = new URLSearchParams(searchParams.toString())
      next.set("tab", "membres")
      router.replace(`/admin?${next.toString()}`)
    }
  }, [rawTab, searchParams, router])

  // Context Panel State
  const [panelOpen, setPanelOpen] = useState(false)
  const [panelTitle, setPanelTitle] = useState("")
  const [panelType, setPanelType] = useState<"user" | "kyc" | "broker" | "signal" | null>(null)
  const [panelData, setPanelData] = useState<any>(null)
  const [panelBreadcrumb, setPanelBreadcrumb] = useState<string | undefined>(undefined)

  // Operations Center Data
  const [opsData, setOpsData] = useState<any>(null)
  const [loadingOps, setLoadingOps] = useState(true)
  const [errorOps, setErrorOps] = useState<string | null>(null)

  // Support tickets for sidebar badge
  const [tickets, setTickets] = useState<any[]>([])

  // Fetch support ticket count for badge
  useEffect(() => {
    fetch("/api/admin/support")
      .then(r => r.json())
      .then(data => setTickets(Array.isArray(data?.messages) ? data.messages : []))
      .catch(() => {})
  }, [])

  // Refetch registration from the active tab (used by the shared context panel)
  const activeRefetch = useRef<(() => void) | null>(null)
  const registerRefetch: RegisterRefetch = useCallback((fn) => {
    activeRefetch.current = fn ?? null
  }, [])

  const openPanel = useCallback((args: OpenPanelArgs) => {
    setPanelTitle(args.title)
    setPanelType(args.type)
    setPanelData(args.data)
    setPanelBreadcrumb(args.breadcrumb ?? getTabLabel(activeTab))
    setPanelOpen(true)
  }, [activeTab])

  // Fetch Operations Center data
  const fetchOperations = useCallback(async () => {
    setLoadingOps(true)
    setErrorOps(null)
    try {
      const { ok, data } = await cachedGet("/api/admin/operations")
      if (ok) {
        setOpsData(data)
      } else {
        setErrorOps("Erreur de chargement des opérations")
      }
    } catch (err) {
      console.error(err)
      setErrorOps("Erreur de chargement des opérations")
    } finally {
      setLoadingOps(false)
    }
  }, [])

  // Helper: execute an action, show toast with undo button
  const undoableAction = useCallback(async (
    execute: () => Promise<boolean>,
    undo: () => Promise<void>,
    successMsg: string,
  ) => {
    const ok = await execute()
    if (!ok) return
    toast.success(successMsg, {
      action: {
        label: "Annuler",
        onClick: async () => {
          await undo()
          toast.info("Action annulée")
          invalidateAdminCache()
          activeRefetch.current?.()
        },
      },
      duration: 6000,
    })
  }, [])

  const refreshOps = useCallback(() => {
    invalidateAdminCache()
    fetchOperations()
  }, [fetchOperations])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchOperations()
    // Dashboard live par défaut : auto-refresh 10s
    const id = setInterval(fetchOperations, 10_000)
    return () => clearInterval(id)
  }, [fetchOperations])

  // Context Panel Action Executions
  const handlePanelAction = async (actionType: string, extraData?: any) => {
    invalidateAdminCache()
    try {
      if (actionType === "suspend" || actionType === "reactivate") {
        const makeActive = actionType === "reactivate"
        await undoableAction(
          async () => {
            const res = await fetch("/api/admin/members", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: extraData.id, isActive: makeActive }),
            })
            if (res.ok) { activeRefetch.current?.(); setPanelOpen(false); return true }
            return false
          },
          async () => {
            await fetch("/api/admin/members", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: extraData.id, isActive: !makeActive }),
            })
          },
          `Utilisateur ${makeActive ? "réactivé" : "suspendu"}`,
        )
      } else if (actionType === "kyc_approve" || actionType === "kyc_reject") {
        const status = actionType === "kyc_approve" ? "APPROVED" : "REJECTED"
        const res = await fetch(`/api/admin/kyc/${extraData.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status, notes: extraData.notes || "Approuvé/Refusé via le panneau d'opérations" }),
        })
        if (res.ok) {
          activeRefetch.current?.()
          fetchOperations()
          setPanelOpen(false)
          toast.success("Document KYC traité.")
        } else {
          toast.error("Erreur lors du traitement KYC.")
        }
      } else if (actionType === "broker_approve" || actionType === "broker_reject") {
        const status = actionType === "broker_approve" ? "APPROVED" : "REJECTED"
        const res = await fetch(`/api/admin/broker/${extraData.id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status, notes: extraData.notes || "Traité via le panneau d'opérations" }),
        })
        if (res.ok) {
          activeRefetch.current?.()
          fetchOperations()
          setPanelOpen(false)
          toast.success("Compte broker traité.")
        } else {
          toast.error("Erreur lors du traitement broker.")
        }
      } else if (actionType === "change_role") {
        const rolesRes = await fetch("/api/admin/roles")
        if (!rolesRes.ok) { toast.error("Erreur lors du chargement des rôles."); return }
        const roles = await rolesRes.json()
        const role = roles.find((r: any) => r.name === extraData.roleName)
        if (!role) { toast.error("Rôle introuvable."); return }
        const prevRole = roles.find((r: any) => r.name === extraData.prevRoleName)
        await undoableAction(
          async () => {
            const updateRes = await fetch("/api/admin/members", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: extraData.id, roleId: role.id }),
            })
            if (updateRes.ok) {
              activeRefetch.current?.()
              setPanelOpen(false)
              return true
            }
            return false
          },
          async () => {
            if (!prevRole) {
              toast.error("Rôle précédent introuvable — annulation impossible.")
              return
            }
            await fetch("/api/admin/members", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: extraData.id, roleId: prevRole.id }),
            })
            activeRefetch.current?.()
          },
          `Rôle changé en ${extraData.roleName}`,
        )
      } else if (actionType === "revoke_sessions") {
        const res = await fetch("/api/admin/members/revoke-sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: extraData.id }),
        })
        if (res.ok) {
          setPanelOpen(false)
          toast.success("Toutes les sessions de l'utilisateur ont été révoquées.")
        } else {
          toast.error("Erreur lors de la révocation des sessions.")
        }
      } else if (actionType === "reset_realtime") {
        const res = await fetch("/api/admin/members/reset-realtime", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: extraData.id }),
        })
        if (res.ok) {
          setPanelOpen(false)
          toast.success("Utilisateur déconnecté de tous ses appareils. Il devra se reconnecter.")
        } else {
          toast.error("Échec de la déconnexion. Réessayez.")
        }
      } else if (actionType === "mark_messages_read") {
        const res = await fetch("/api/admin/members/mark-messages-read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: extraData.id }),
        })
        if (res.ok) {
          setPanelOpen(false)
          toast.success("Tous les messages de l'utilisateur ont été marqués comme lus.")
        } else {
          toast.error("Erreur lors de la mise à jour des messages.")
        }
      } else if (actionType === "reset_email") {
        const prevStatus = extraData.emailStatus || "BOUNCED"
        await undoableAction(
          async () => {
            const res = await fetch("/api/admin/members", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: extraData.id, emailStatus: "OK" }),
            })
            if (res.ok) { activeRefetch.current?.(); setPanelOpen(false); return true }
            return false
          },
          async () => {
            await fetch("/api/admin/members", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: extraData.id, emailStatus: prevStatus }),
            })
          },
          "Email réinitialisé",
        )
      } else if (actionType === "toggle_signal_override") {
        const prevValue = extraData.prevValue ?? !extraData.value
        await undoableAction(
          async () => {
            const res = await fetch("/api/admin/members", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: extraData.id, signalsAccessOverride: extraData.value }),
            })
            if (res.ok) {
              setPanelData((prev: any) => (prev ? { ...prev, signalsAccessOverride: extraData.value } : prev))
              activeRefetch.current?.()
              fetchOperations()
              setPanelOpen(false)
              return true
            }
            return false
          },
          async () => {
            await fetch("/api/admin/members", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ userId: extraData.id, signalsAccessOverride: prevValue }),
            })
            setPanelData((prev: any) => (prev ? { ...prev, signalsAccessOverride: prevValue } : prev))
          },
          extraData.value ? "Accès aux signaux exceptionnel accordé." : "Accès aux signaux exceptionnel révoqué.",
        )
      } else if (actionType === "force_onboarding") {
        const res = await fetch("/api/admin/members", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId: extraData.id, onboardingStatus: "ACTIVE" }),
        })
        if (res.ok) {
          activeRefetch.current?.()
          setPanelOpen(false)
          toast.success("L'utilisateur a été validé manuellement. Il peut accéder au tableau de bord.")
        } else {
          toast.error("Erreur lors de la validation manuelle.")
        }
      } else if (actionType === "delete_user") {
        const res = await fetch(`/api/admin/members?userId=${extraData.id}`, { method: "DELETE" })
        if (res.ok) {
          activeRefetch.current?.()
          setPanelOpen(false)
          toast.success("Utilisateur supprimé avec succès.")
        } else {
          toast.error("Erreur lors de la suppression.")
        }
      } else if (actionType === "ban_user") {
        const res = await fetch("/api/admin/moderation/bans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: extraData.email, reason: extraData.reason }),
        })
        if (res.ok) {
          activeRefetch.current?.()
          setPanelOpen(false)
          toast.success(`${extraData.email} banni et blacklisté`)
        } else {
          toast.error("Erreur lors du bannissement")
        }
      } else if (actionType === "send_user_notification") {
        const res = await fetch("/api/admin/notifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: extraData.id,
            title: extraData.title,
            content: extraData.content,
          }),
        })
        if (res.ok) {
          toast.success("Notification individuelle envoyée avec succès.")
        } else {
          toast.error("Erreur lors de l'envoi de la notification.")
        }
      }
    } catch (err) {
      console.error(err)
    }
  }

  const openTickets = tickets.filter((t: any) => {
    const sd = (t.data ?? {}) as Record<string, unknown>
    return !sd.status || sd.status === "OPEN"
  }).length

  return (
    <div className="min-h-screen text-foreground font-sans antialiased flex pb-20 md:pb-0">

      {/* ============================================================== */}
      {/* MAIN CONTENT */}
      {/* ============================================================== */}
      <main className="flex-1 min-w-0 p-4 md:p-6 lg:p-8">

      <div className="space-y-7 animate-in fade-in-50 duration-200">

        {/* Indicateur de santé du système anti-fraude (#217) */}
        <div className="flex justify-end">
          <FraudStatusIndicator />
        </div>

        {/* ============================================================== */}
        {/* MOBILE SUB-NAVIGATION (horizontal scroll, hidden on md+) */}
        {/* ============================================================== */}
        <div className="relative md:hidden">
          <div className="flex overflow-x-auto flex-nowrap items-center gap-2 pb-1 scrollbar-none [-webkit-overflow-scrolling:touch] snap-x" role="region" aria-label="Onglets d'administration" tabIndex={0}>
            <div className="shrink-0 w-1" />
            {(adminSections.find((s) => s.items.some((item) => item.id === activeTab))?.items ?? []).map((item) => {
              const isActive = item.id === "review"
                ? false
                : item.href.startsWith("/admin?tab=")
                  ? activeTab === item.href.split("tab=")[1]
                  : false
              return (
                <button key={item.id} onClick={() => router.push(item.href)}
                  className={cn("text-xs px-3 min-h-[30px] md:min-h-0 md:py-1.5 rounded-full border transition-colors cursor-pointer shrink-0 snap-start", isActive ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:bg-muted/50")}
                >
                  {item.label}
                </button>
              )
            })}
          </div>
        </div>

        <div key={activeTab} className="animate-fade-in">
        {/* ============================================================== */}
        {/* MODULE VIEWS */}
        {/* ============================================================== */}
        {activeTab === "dashboard" && (
          <DashboardTab opsData={opsData} loadingOps={loadingOps} errorOps={errorOps} router={router} />
        )}

        {activeTab === "membres" && (
          <MembresTab
            cachedGet={cachedGet}
            invalidate={invalidateAdminCache}
            onOpenPanel={openPanel}
            registerRefetch={registerRefetch}
            initialSearch={searchParams.get("search") || ""}
          />
        )}
        </div>

        {activeTab === "requests" && (
          <RequestsTab cachedGet={cachedGet} invalidate={invalidateAdminCache} refreshOps={refreshOps} />
        )}

        {activeTab === "signals" && (
          <SignalsTab cachedGet={cachedGet} invalidate={invalidateAdminCache} onOpenPanel={openPanel} />
        )}

        {activeTab === "kyc" && (
          <KycTab cachedGet={cachedGet} onOpenPanel={openPanel} registerRefetch={registerRefetch} />
        )}

        {activeTab === "broker" && (
          <BrokerTab cachedGet={cachedGet} invalidate={invalidateAdminCache} onOpenPanel={openPanel} registerRefetch={registerRefetch} />
        )}

        {activeTab === "revenue" && (
          <RevenueTab cachedGet={cachedGet} />
        )}

        {activeTab === "analytics" && (
          <AnalyticsTab cachedGet={cachedGet} />
        )}

        {activeTab === "security" && (
          <SecurityTab cachedGet={cachedGet} invalidate={invalidateAdminCache} />
        )}
        {activeTab === "fraud" && (
          <FraudTab />
        )}

        {activeTab === "moderation" && (
          <ModerationTab />
        )}
        {activeTab === "emails" && (
          <EmailsTab cachedGet={cachedGet} opsData={opsData} />
        )}

        {activeTab === "settings" && (
          isSuperAdmin
            ? <SettingsTab cachedGet={cachedGet} />
            : <LockedMessage title="Paramètres" desc="La configuration système est réservée au SUPER_ADMIN." />
        )}

        {activeTab === "notifications" && (
          <NotificationsTab cachedGet={cachedGet} invalidate={invalidateAdminCache} />
        )}

        {activeTab === "bugs" && (
          <BugsTab cachedGet={cachedGet} />
        )}

        {activeTab === "devices" && (
          <DevicesTab />
        )}

        {activeTab === "crons" && (
          isSuperAdmin
            ? <CronsTab />
            : <LockedMessage title="Cron Jobs" desc="La gestion des tâches planifiées est réservée au SUPER_ADMIN." />
        )}

        {!["dashboard","membres","requests","signals","kyc","broker","revenue","analytics","security","fraud","emails","settings","notifications","bugs","devices","crons","moderation"].includes(activeTab) && (
          <EmptyState icon={Settings} title="Onglet inconnu" description="Cet onglet n'existe pas ou n'est plus disponible." />
        )}

      </div>

      {/* Admin sliding contextual detail panel */}
      <AdminContextPanel
        isOpen={panelOpen}
        onClose={() => setPanelOpen(false)}
        title={panelTitle}
        type={panelType}
        data={panelData}
        breadcrumb={panelBreadcrumb}
        onAction={handlePanelAction}
      />
      </main>
    </div>
  )
}
