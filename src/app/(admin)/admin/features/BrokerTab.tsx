"use client"

import { useEffect, useState, useCallback } from "react"
import { Loader2, FileX } from "lucide-react"
import { Card, CardContent, Badge, Button, cn, EmptyState, Page, PageHeader } from "@nba/design-system"
import { BrokerVerification, CachedGet, OpenPanel, RegisterRefetch } from "./types"
import { FilterPills } from "../components/filter-pills"

interface BrokerTabProps {
  cachedGet: CachedGet
  invalidate: () => void
  onOpenPanel: OpenPanel
  registerRefetch: RegisterRefetch
}

export function BrokerTab({ cachedGet, onOpenPanel, registerRefetch }: BrokerTabProps) {
  const [brokerDocs, setBrokerDocs] = useState<BrokerVerification[]>([])
  const [loadingBroker, setLoadingBroker] = useState(false)
  const [brokerPage, setBrokerPage] = useState(1)
  const [brokerTotalPages, setBrokerTotalPages] = useState(1)
  const [brokerStatusFilter, setBrokerStatusFilter] = useState("ALL")
  const [brokerError, setBrokerError] = useState(false)

  const fetchBroker = useCallback(async () => {
    setLoadingBroker(true)
    try {
      const params = new URLSearchParams()
      if (brokerStatusFilter !== "ALL") params.set("status", brokerStatusFilter)
      params.set("page", String(brokerPage))
      const { ok, data } = await cachedGet(`/api/admin/broker?${params}`)
      if (ok) {
        setBrokerDocs(data.docs ?? data)
        setBrokerTotalPages(data.pagination?.totalPages ?? 1)
        setBrokerError(false)
      } else {
        setBrokerError(true)
      }
    } catch (err) {
      console.error(err)
      setBrokerError(true)
    } finally {
      setLoadingBroker(false)
    }
  }, [cachedGet, brokerStatusFilter, brokerPage])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchBroker()
    registerRefetch(() => {
      fetchBroker()
    })
    return () => registerRefetch(null)
  }, [fetchBroker, registerRefetch])

  return (
    // -mx compense le padding du main parent (admin/page) : même géométrie, gabarit uniforme.
    <Page gap={6} className="-mx-4 sm:-mx-6 lg:-mx-8">
      <PageHeader
        title="Vérifications Broker"
        description="Vérifie la liaison de compte broker des utilisateurs avec les vidéos fournies."
        actions={
        <FilterPills
          options={[
            { value: "ALL", label: "Tous" },
            { value: "PENDING", label: "PENDING" },
            { value: "APPROVED", label: "APPROVED" },
            { value: "REJECTED", label: "REJECTED" },
          ]}
          active={brokerStatusFilter}
          onChange={(v) => { setBrokerStatusFilter(v); setBrokerPage(1) }}
        />
        }
      />
      {loadingBroker ? (
        <div className="py-20 flex justify-center"><Loader2 className="animate-spin text-primary" /></div>
      ) : brokerDocs.length > 0 ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {brokerDocs.map((doc) => (
              <Card key={doc.id} className="border-border/60 bg-card">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-bold text-foreground text-xs">{doc.user?.name}</h4>
                      <p className="text-xs text-muted-foreground">{doc.user?.email}</p>
                    </div>
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-xs uppercase",
                        doc.status === "APPROVED" && "bg-success/10 text-success border-success/20",
                        doc.status === "REJECTED" && "bg-destructive/10 text-destructive border-destructive/20",
                        doc.status === "PENDING" && "bg-amber-500/10 text-amber-600 border-amber-500/20"
                      )}
                    >
                      {doc.status}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-muted/40 border border-border/60 text-xs">
                    <div>
                      <span className="text-xs text-muted-foreground block uppercase">Broker</span>
                      <span className="font-semibold text-foreground">{doc.brokerName}</span>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground block uppercase">Numéro Compte</span>
                      <span className="font-semibold text-foreground">{doc.accountId}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs text-muted-foreground">
                    <span>Soumis le : {new Date(doc.submittedAt || doc.createdAt).toLocaleDateString("fr-FR")}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-xs border-border h-7 cursor-pointer"
                      onClick={() => {
                        onOpenPanel({ title: "Vérification Broker", type: "broker", data: doc })
                      }}
                    >
                      Visionner Preuve
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          {brokerTotalPages > 1 && (
            <div className="flex items-center justify-center gap-4 pt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={brokerPage <= 1}
                onClick={() => setBrokerPage((p) => Math.max(1, p - 1))}
                className="text-xs cursor-pointer"
              >
                ← Précédent
              </Button>
              <span className="text-xs text-muted-foreground">
                Page {brokerPage} / {brokerTotalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={brokerPage >= brokerTotalPages}
                onClick={() => setBrokerPage((p) => p + 1)}
                className="text-xs cursor-pointer"
              >
                Suivant →
              </Button>
            </div>
          )}
        </>
      ) : brokerError ? (
        <div className="flex items-center justify-between gap-3 rounded-md border border-destructive/25 bg-destructive/5 px-4 py-3 text-xs text-destructive" role="alert">
          <span>Impossible de charger les vérifications broker.</span>
          <Button size="sm" variant="outline" onClick={() => fetchBroker()}>Réessayer</Button>
        </div>
      ) : (
        <EmptyState
          icon={FileX}
          title="Aucune vérification broker"
          description="Les demandes de liaison de compte broker apparaîtront ici. Appuyez sur B pour tout réinitialiser."
          shortcut="B"
          action={{
            label: brokerStatusFilter !== "ALL" ? "Toutes les vérifications" : "Actualiser",
            onClick: () => { setBrokerStatusFilter("ALL"); setBrokerPage(1) },
          }}
        />
      )}
    </Page>
  )
}
