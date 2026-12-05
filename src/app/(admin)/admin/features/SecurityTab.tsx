"use client"

import { useEffect, useState, useCallback } from "react"
import { Loader2, EyeOff, ShieldCheck } from "lucide-react"
import { toast } from "sonner"
import { Card, CardContent, Button, DualRender } from "@nba/design-system"
import { EmptyState } from "@nba/design-system"
import { useConfirm } from "@nba/components/confirm-dialog"
import { CachedGet } from "./types"

interface SecurityTabProps {
  cachedGet: CachedGet
  invalidate: () => void
}

export function SecurityTab({ cachedGet, invalidate }: SecurityTabProps) {
  const { confirm, node } = useConfirm()
  const [securityData, setSecurityData] = useState<any>(null)
  const [loadingSecurity, setLoadingSecurity] = useState(false)
  const [sessions, setSessions] = useState<any[]>([])
  const [loadingSessions, setLoadingSessions] = useState(false)
  const [securityError, setSecurityError] = useState(false)

  const refresh = useCallback(async () => {
    setLoadingSecurity(true)
    setLoadingSessions(true)
    let failed = false
    try {
      const { ok, data } = await cachedGet("/api/admin/security")
      if (ok) setSecurityData(data)
      else failed = true
    } catch (err) {
      console.error(err)
      failed = true
    } finally {
      setLoadingSecurity(false)
    }
    try {
      const { ok, data } = await cachedGet("/api/admin/security/sessions")
      if (ok) setSessions(data || [])
      else failed = true
    } catch (err) {
      console.error(err)
      failed = true
    } finally {
      setLoadingSessions(false)
    }
    setSecurityError(failed)
  }, [cachedGet])

  const fetchSecurity = refresh
  const fetchSessions = refresh

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh()
    const id = setInterval(refresh, 30_000)
    return () => clearInterval(id)
  }, [refresh])

  async function handleRevokeSession(id: string) {
    confirm({
      title: "Révoquer cette session ?",
      description: "L'utilisateur devra se reconnecter.",
      confirmLabel: "Révoquer",
      onConfirm: async () => {
        invalidate()
        try {
          const res = await fetch(`/api/admin/security/sessions/${id}`, { method: "DELETE" })
          if (res.ok) {
            fetchSessions()
            toast.success("Session révoquée avec succès.")
          } else {
            toast.error("Erreur lors de la révocation de la session.")
          }
        } catch {
          toast.error("Erreur lors de la révocation de la session.")
        }
      },
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-border/40 pb-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Centre de sécurité</h1>
          <p className="text-xs text-muted-foreground mt-1">
            Surveillez les connexions récentes et détectez d&apos;éventuelles tentatives d&apos;intrusion.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refresh()} className="shrink-0">
          Actualiser
        </Button>
      </div>

      {securityError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-xs text-destructive" role="alert">
          <span>Impossible de charger le centre de sécurité.</span>
          <Button size="sm" variant="outline" onClick={() => refresh()}>Réessayer</Button>
        </div>
      )}

      {loadingSecurity ? (
        <div className="py-10 flex justify-center">
          <Loader2 className="animate-spin text-primary size-6" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Connexions récentes */}
      <Card className="border-border/60 bg-card shadow-sm">
        <CardContent className="p-5">
          <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground pb-3.5 border-b border-border/40">
            Sessions récentes
          </h3>
              <div className="pt-4 space-y-3">
                {securityData?.activeSessions > 0 ? (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Sessions ouvertes</span>
                      <span className="font-bold text-foreground">{securityData.activeSessions}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">IPs uniques</span>
                      <span className="font-bold text-foreground">{securityData.uniqueIps || 0}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Dernière connexion</span>
                      <span className="text-muted-foreground">{securityData.lastLogin || "—"}</span>
                    </div>
                  </>
                ) : (
                  <EmptyState icon={EyeOff} title="Aucune session active" description="Aucune session en cours pour ce compte." />
                )}
              </div>
            </CardContent>
          </Card>

          {/* Tentatives de force brute */}
          <Card className="border-border/60 bg-card shadow-sm">
            <CardContent className="p-5">
              <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground pb-3.5 border-b border-border/40">
                Tentatives de connexion échouées
              </h3>
              <div className="pt-4 space-y-3">
                {securityData?.failedLogins > 0 ? (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Échecs aujourd&apos;hui</span>
                      <span className="font-bold text-destructive">{securityData.failedLogins}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Dernière tentative</span>
                      <span className="text-muted-foreground">{securityData.lastFailedAttempt || "—"}</span>
                    </div>
                  </>
                ) : (
                  <EmptyState icon={ShieldCheck} title="Aucune tentative suspecte" description="Aucune connexion échouée récente." />
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Sessions récentes */}
      <DualRender
        desktop={
          <Card className="border-border/60 bg-card shadow-sm">
            <CardContent className="p-5">
              <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground pb-3.5 border-b border-border/40">
            Sessions récentes
          </h3>
          {loadingSessions ? (
            <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-primary" /></div>
          ) : sessions.length > 0 ? (
            <div className="overflow-x-auto" role="region" aria-label="Sessions actives" tabIndex={0}>
              <table className="admin-table w-full min-w-[680px] text-xs text-left">
                <thead>
                  <tr className="border-b border-border/40 bg-card/30 text-muted-foreground font-bold uppercase tracking-wider text-xs">
                    <th className="px-4 py-3">Utilisateur</th>
                    <th className="px-4 py-3">IP</th>
                    <th className="px-4 py-3">User-Agent</th>
                    <th className="px-4 py-3">Créée le</th>
                    <th className="px-4 py-3">Expire le</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {sessions.map((s) => (
                    <tr key={s.id} className="hover:bg-card/30 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-foreground">{s.user?.name || "—"}</p>
                        <p className="text-xs text-muted-foreground">{s.user?.email || "—"}</p>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{s.ipAddress || "—"}</td>
                      <td className="px-4 py-3 text-muted-foreground max-w-xs truncate">{s.userAgent || "—"}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {new Date(s.createdAt).toLocaleDateString("fr-FR")}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {new Date(s.expiresAt).toLocaleDateString("fr-FR")}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button
                          variant="destructive"
                          size="sm"
                          className="text-xs h-7 px-3.5 cursor-pointer"
                          onClick={() => handleRevokeSession(s.id)}
                        >
                          Révoquer
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            ) : (
              <EmptyState icon={EyeOff} title="Aucune session enregistrée" description="L'historique des sessions récentes est vide." />
            )}
          </CardContent>
          </Card>
        }
        mobile={
          <div className="space-y-3 md:hidden">
            {loadingSessions ? (
              <div className="py-10 flex justify-center"><Loader2 className="animate-spin text-primary" /></div>
            ) : sessions.length === 0 ? (
              <EmptyState icon={EyeOff} title="Aucune session enregistrée" description="L'historique des sessions récentes est vide." />
            ) : (
              sessions.map((s) => (
                <Card key={s.id} className="border-border/60 bg-card shadow-sm">
                  <CardContent className="p-4 space-y-2">
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{s.user?.name || "—"}</p>
                      <p className="text-xs text-muted-foreground truncate">{s.user?.email || "—"}</p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-mono">{s.ipAddress || "—"}</span>
                      <span aria-hidden="true">·</span>
                      <span>Créée le {new Date(s.createdAt).toLocaleDateString("fr-FR")}</span>
                    </div>
                    <Button
                      variant="destructive"
                      className="w-full min-h-[44px] text-sm"
                      onClick={() => handleRevokeSession(s.id)}
                    >
                      Révoquer
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        }
      />
      {node}
    </div>
  )
}
