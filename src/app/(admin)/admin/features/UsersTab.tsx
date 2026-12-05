"use client"

import { useEffect, useState, useCallback } from "react"
import { Search, Loader2 } from "lucide-react"
import { Card, CardContent, Badge, Button, Input, cn, EmptyState, DualRender } from "@nba/design-system"
import { Member, CachedGet, OpenPanel, RegisterRefetch } from "./types"
import { useDebouncedValue } from "@nba/design-system/hooks/use-debounced-value"
import { trackSearch } from "../lib/track-search"
import { ROLE_LABELS, ONBOARDING_STATUS_LABELS } from "@nba/lib/labels"

interface UsersTabProps {
  cachedGet: CachedGet
  invalidate: () => void
  onOpenPanel: OpenPanel
  registerRefetch: RegisterRefetch
  initialSearch?: string
}

export function UsersTab({ cachedGet, onOpenPanel, registerRefetch, initialSearch = "" }: UsersTabProps) {
  const [members, setMembers] = useState<Member[]>([])
  const [loadingMembers, setLoadingMembers] = useState(false)
  const [searchUser, setSearchUser] = useState(initialSearch)
  const [membersError, setMembersError] = useState(false)
  const debouncedSearchUser = useDebouncedValue(searchUser, 300)

  const fetchMembers = useCallback(async () => {
    setLoadingMembers(true)
    setMembersError(false)
    try {
      const url = debouncedSearchUser ? `/api/admin/members?q=${encodeURIComponent(debouncedSearchUser)}` : "/api/admin/members"
      const { ok, data } = await cachedGet(url)
      if (ok) {
        setMembers(Array.isArray(data.members) ? data.members : [])
        if (debouncedSearchUser) {
          const count = Array.isArray(data.members) ? data.members.length : 0
          trackSearch(debouncedSearchUser, "users", count)
        }
      } else {
        setMembersError(true)
      }
    } catch (err) {
      console.error(err)
      setMembersError(true)
    } finally {
      setLoadingMembers(false)
    }
  }, [cachedGet, debouncedSearchUser])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchMembers()
    registerRefetch(() => {
      fetchMembers()
    })
    return () => registerRefetch(null)
  }, [fetchMembers, registerRefetch])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-border/40 pb-5">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Gestion des membres</h1>
          <p className="text-xs text-muted-foreground mt-1">
            Recherchez des comptes, modifiez les accès ou suspendez les abonnés.
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher par nom, email..."
            value={searchUser}
            onChange={(e) => setSearchUser(e.target.value)}
            className="pl-9 bg-background border-border text-xs text-foreground"
          />
        </div>
        <Button variant="default" size="sm" onClick={fetchMembers} className="cursor-pointer">
          Rechercher
        </Button>
      </div>

      <DualRender
        desktop={
          <Card className="border-border/60 bg-card shadow-sm">
            <div className="overflow-x-auto" role="region" aria-label="Liste des utilisateurs" tabIndex={0}>
          <table className="admin-table w-full min-w-[720px] text-xs text-left">
            <thead>
              <tr className="border-b border-border/40 bg-card/30 text-muted-foreground font-bold uppercase tracking-wider text-xs">
                <th className="px-6 py-3">Utilisateur</th>
                <th className="px-6 py-3">Rôle</th>
                <th className="px-6 py-3">WhatsApp</th>
                <th className="px-6 py-3">Onboarding</th>
                <th className="px-6 py-3">Statut</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {loadingMembers ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center"><Loader2 className="animate-spin text-primary inline" /></td>
                </tr>
              ) : membersError ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-rose-600 text-xs" role="alert">Erreur de chargement. <button className="underline cursor-pointer" onClick={fetchMembers}>Réessayer</button></td>
                </tr>
              ) : members.length > 0 ? (
                members.map((member) => (
                  <tr key={member.id} className="hover:bg-card/30 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="size-8 rounded-full bg-primary/10 flex items-center justify-center font-bold text-primary">
                          {(member.name || member.email || "?").slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-foreground">{member.name || "—"}</p>
                          <p className="text-xs text-muted-foreground">{member.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-semibold text-muted-foreground">{ROLE_LABELS[member.role?.name ?? ""] ?? member.role?.name ?? "—"}</td>
                    <td className="px-6 py-4 text-muted-foreground">{member.phone || "—"}</td>
                    <td className="px-6 py-4">
                      <Badge variant="outline" className="text-xs border-border py-0.5 px-2">
                        {ONBOARDING_STATUS_LABELS[member.onboardingStatus ?? ""] ?? member.onboardingStatus ?? "—"}
                      </Badge>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant="outline" className={cn(member.isActive ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : "bg-rose-500/10 text-rose-600 border-rose-500/20")}>
                        {member.isActive ? "Actif" : "Suspendu"}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                        onClick={() => {
                          onOpenPanel({ title: "Détails Utilisateur", type: "user", data: member })
                        }}
                      >
                        Voir
                      </Button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="py-12 text-center"><EmptyState icon={Search} title="Aucun membre trouvé" description="Essayez de modifier votre recherche." /></td>
                </tr>
              )}
            </tbody>
              </table>
            </div>
          </Card>
        }
        mobile={
          <div className="space-y-3 md:hidden">
            {loadingMembers ? (
              <div className="py-12 flex justify-center"><Loader2 className="animate-spin text-primary" /></div>
            ) : membersError ? (
              <p role="alert" className="text-xs text-rose-600 text-center py-8">Erreur de chargement. <button className="underline cursor-pointer min-h-[44px] px-2" onClick={fetchMembers}>Réessayer</button></p>
            ) : members.length === 0 ? (
              <EmptyState icon={Search} title="Aucun membre trouvé" description="Essayez de modifier votre recherche." />
            ) : (
              members.map((member) => (
                <Card key={member.id} className="border-border/60 bg-card shadow-sm">
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="size-10 rounded-full bg-primary/10 flex items-center justify-center font-bold text-primary shrink-0">
                        {(member.name || member.email || "?").slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold truncate">{member.name || "—"}</p>
                        <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                      </div>
                      <Badge variant="outline" className={cn(member.isActive ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : "bg-rose-500/10 text-rose-600 border-rose-500/20")}>
                        {member.isActive ? "Actif" : "Suspendu"}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="font-medium">{ROLE_LABELS[member.role?.name ?? ""] ?? member.role?.name ?? "—"}</span>
                      <span aria-hidden="true">·</span>
                      <Badge variant="outline" className="text-xs border-border py-0.5 px-2">{ONBOARDING_STATUS_LABELS[member.onboardingStatus ?? ""] ?? member.onboardingStatus ?? "—"}</Badge>
                    </div>
                    <Button
                      variant="outline"
                      className="w-full min-h-[44px] text-sm"
                      onClick={() => onOpenPanel({ title: "Détails Utilisateur", type: "user", data: member })}
                    >
                      Voir la fiche
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        }
      />
    </div>
  )
}
