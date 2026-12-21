  "use client"

import { useEffect, useState, useCallback, useMemo, useRef } from "react"
import Link from "next/link"
import { motion } from "motion/react"
import {Card, CardContent, Input, Button, cn, EmptyState, Page, PageHeader, Select, SelectTrigger, SelectValue, SelectContent, SelectItem} from "@nba/design-system"
import { useDebouncedValue } from "@nba/design-system/hooks/use-debounced-value"
import {
  Radio,
  Search,
  RefreshCw,
  Clock,
  Image as ImageIcon,
  Loader2,
  Info,
  SlidersHorizontal,
  Star,
  Archive,
} from "lucide-react"
import { MarkdownMessage } from "@nba/lib/markdown"
import { parseSignalHeadline } from "@nba/lib/signal-headline"
import { useSocket } from "@nba/lib/hooks/use-socket"
import { useNotificationSound } from "@nba/lib/hooks/use-notification-sound"
import { MobileFilterSheet } from "./mobile-filter-sheet"
import { ConnectionStatus } from "./connection-status"
import {
  DEFAULT_FILTERS,
  MARKET_OPTIONS,
  PERIOD_OPTIONS,
  STATUS_OPTIONS,
  countActiveFilters,
  type SignalFilters,
} from "./signal-filters"

interface SignalData {
  id: string
  content: string
  imageUrl: string | null
  imageUrls: string[]
  publishedAt: string | null
  createdAt: string
  creatorName: string
  audience: string[]
  read: boolean
  isNew: boolean
  viewCount: number
  favorited: boolean
  archived: boolean
  taken: boolean
}

interface Pagination {
  page: number
  limit: number
  total: number
  totalPages: number
}

interface Summary {
  new: number
  unread: number
  group: string | null
  lastUpdate: string | null
}

interface ApiResponse {
  signals: SignalData[]
  activePlans: { id: string; name: string }[]
  pagination: Pagination
  summary: Summary
}

function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diffDays = Math.floor((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24))

  if (diffDays === 0) return "Aujourd'hui"
  if (diffDays === 1) return "Hier"
  if (diffDays <= 7) return "Cette semaine"
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
}

function formatTime(dateStr: string): string {
  return new Date(dateStr).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
}

function getDateGroup(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const diffDays = Math.floor((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24))

  if (diffDays === 0) return "Aujourd'hui"
  if (diffDays === 1) return "Hier"
  return target.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })
}

function SignalCard({ signal, justArrived }: { signal: SignalData; justArrived?: boolean }) {
  const Comp = justArrived ? motion.div : "div"
  const head = parseSignalHeadline(signal.content)
  const timestamp = signal.publishedAt || signal.createdAt
  return (
    <Comp
      {...(justArrived ? { initial: { x: 20, opacity: 0 }, animate: { x: 0, opacity: 1 }, transition: { duration: 0.3 } } : {})}
    >
    <Link href={`/dashboard/signals/${signal.id}`} className="block group">
      <Card className={cn(
        "relative overflow-hidden border border-border/50 bg-card hover:border-primary/30 transition-all duration-200 cursor-pointer",
        justArrived && "ring-2 ring-primary/60"
      )}>
        {!signal.read && <span className="absolute inset-y-0 left-0 w-1 bg-primary" aria-hidden="true" />}
        <CardContent className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <Clock className="size-4 shrink-0" />
              <span>{formatRelativeDate(timestamp)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatTime(timestamp)}</span>
              {!signal.read && (
                <span className="flex items-center gap-1 text-primary">
                  <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                  {signal.isNew ? "Nouveau" : "Non lu"}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {signal.taken && (
                <span className="text-xs font-bold text-success bg-emerald-100 rounded-full px-2 py-0.5">
                  Tradé ✓
                </span>
              )}
              {signal.favorited && <Star className="size-4 fill-amber-400 text-amber-400" />}
              {signal.archived && <Archive className="size-4 text-primary" />}
            </div>
          </div>

          {head && (
            <div className="flex items-baseline gap-3 border-b border-dashed border-border pb-3">
              <span
                className={cn(
                  "label-mono px-1.5 py-0.5 border",
                  head.side === "BUY" ? "border-success/40 bg-success/10 text-success" : "border-destructive/40 bg-destructive/10 text-destructive"
                )}
              >
                {head.side === "BUY" ? "Achat" : "Vente"}
              </span>
              <span className="font-display text-2xl leading-none">{head.symbol}</span>
              {head.entry && (
                <span className="ml-auto font-mono text-sm tabular-nums text-foreground">
                  <span className="text-muted-foreground">@ </span>{head.entry}
                </span>
              )}
            </div>
          )}

          {(!head || head.rest) && (
            <div className={cn(
              "text-foreground whitespace-pre-wrap leading-relaxed break-words line-clamp-6",
              head ? "font-mono text-xs tabular-nums" : "text-sm"
            )}>
              <MarkdownMessage content={head ? head.rest : signal.content} />
            </div>
          )}

          {Array.isArray(signal.imageUrls) && signal.imageUrls.length > 0 && (
            <div className="flex gap-2 pt-1">
              {signal.imageUrls.slice(0, 2).map((url, idx) => (
                <div key={idx} className="relative overflow-hidden rounded-lg border border-border/60 bg-background/50 aspect-video w-24 sm:w-28 shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`/api/files/${url}`}
                    alt=""
                    loading="lazy"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                </div>
              ))}
              {signal.imageUrls.length > 2 && (
                <div className="flex items-center justify-center aspect-video w-24 sm:w-28 shrink-0 rounded-lg border border-border/60 bg-muted/30">
                  <div className="text-center">
                    <ImageIcon className="size-4 mx-auto text-muted-foreground" />
                    <span className="text-xs text-muted-foreground font-medium">+{signal.imageUrls.length - 2}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {signal.imageUrl && !signal.imageUrls?.length && (
            <div className="relative overflow-hidden rounded-lg border border-border/60 bg-background/50 aspect-video max-w-sm w-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/files/${signal.imageUrl}`}
                alt=""
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover"
              />
            </div>
          )}

        </CardContent>
      </Card>
    </Link>
    </Comp>
  )
}

function ScrollableRow({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // N'affiche le fondu de droite que si le contenu déborde encore vers la droite
  // (indice de défilement sur mobile ; masqué sur sm+ où les puces passent à la ligne).
  const [canScrollRight, setCanScrollRight] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      setCanScrollRight(el.scrollWidth > el.clientWidth + 4 && el.scrollLeft + el.clientWidth < el.scrollWidth - 8)
    }
    // Mesure initiale différée : pas de setState synchrone dans l'effet
    // (règle react-hooks/set-state-in-effect).
    const raf = requestAnimationFrame(update)
    el.addEventListener("scroll", update, { passive: true })
    window.addEventListener("resize", update)
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null
    ro?.observe(el)
    return () => {
      cancelAnimationFrame(raf)
      el.removeEventListener("scroll", update)
      window.removeEventListener("resize", update)
      ro?.disconnect()
    }
  }, [])

  return (
    <div className="relative sm:static">
      <div
        ref={ref}
        role="region"
        aria-label={label}
        tabIndex={0}
        className="flex gap-2 overflow-x-auto -mx-6 px-6 pb-2 scroll-px-6 snap-x snap-mandatory sm:flex-wrap sm:overflow-visible sm:mx-0 sm:px-0 sm:pb-0 [&::-webkit-scrollbar]:hidden"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {children}
      </div>
      {canScrollRight && (
        <div aria-hidden="true" className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-background to-transparent pointer-events-none sm:hidden" />
      )}
    </div>
  )
}

export function SignalsView() {
  const [signals, setSignals] = useState<SignalData[]>([])
  const [pagination, setPagination] = useState<Pagination | null>(null)
  const [summary, setSummary] = useState<Summary | null>(null)
  const [filters, setFilters] = useState<SignalFilters>(DEFAULT_FILTERS)
  const activeFilterCount = countActiveFilters(filters)
  const [activePlanId, setActivePlanId] = useState<string>("all")
  const [activePlans, setActivePlans] = useState<{ id: string; name: string }[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)

  const debouncedSearch = useDebouncedValue(searchQuery, 300)
  const [liveArrivals, setLiveArrivals] = useState<Set<string>>(new Set())
  const liveArrivalsRef = useRef<Set<string>>(new Set())
  const { playForType } = useNotificationSound()

  // Temps réel : un signal publié déclenche un refresh instantané et synchronisé
  // pour tous les abonnés connectés (canal 'signal' du serveur WebSocket).
  const { subscribe, socket, status } = useSocket()

  const availableMarkets = useMemo(() => {
    if (!summary || !summary.group || summary.group === "Tous les signaux") {
      return MARKET_OPTIONS
    }

    const groupStr = summary.group.toLowerCase()
    const hasForex = groupStr.includes("forex")
    const hasDeriv = groupStr.includes("deriv")

    return MARKET_OPTIONS.filter((m) => {
      if (m.key === "forex" && !hasForex) return false
      if (m.key === "indices" && !hasDeriv) return false
      if (m.key === "forex+indices" && (!hasForex || !hasDeriv)) return false
      return true
    })
  }, [summary])

  const fetchSignals = useCallback(async (pageNum: number, append: boolean) => {
    const params = new URLSearchParams()
    params.set("page", String(pageNum))
    params.set("limit", "20")
    if (debouncedSearch) params.set("search", debouncedSearch)
    if (filters.status !== "all") params.set("filter", filters.status)
    if (filters.period !== "all") params.set("period", filters.period)
    if (filters.market !== "all") params.set("market", filters.market)
    if (activePlanId !== "all") params.set("plan", activePlanId)

    try {
      if (append) setLoadingMore(true)
      else setLoading(true)
      setError(null)

      const res = await fetch(`/api/dashboard/signals?${params}`)
      if (!res.ok) {
        if (res.status === 401) {
          window.location.href = "/login"
          return
        }
        // Message user-friendly renvoyé par l'API (pas de détails techniques).
        let msg = "Erreur lors du chargement des signaux"
        try {
          const body = (await res.json()) as { error?: string }
          if (body?.error) msg = body.error
        } catch {
          // corps non-JSON : on garde le message générique
        }
        throw new Error(msg)
      }

      const data: ApiResponse = await res.json()
      const sigs = Array.isArray(data.signals) ? data.signals : []
      if (append) {
        setSignals((prev) => [...prev, ...sigs])
      } else {
        setSignals(sigs)
      }
      if (Array.isArray(data.activePlans)) setActivePlans(data.activePlans)
      setPagination(data.pagination ?? { page: 1, totalPages: 1, totalCount: 0 })
      setSummary(data.summary ?? {})
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue")
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [debouncedSearch, filters, activePlanId])

  useEffect(() => {
    fetchSignals(1, false)
  }, [fetchSignals])

  useEffect(() => {
    const off = subscribe<{ signalId?: string }>("signal", (payload) => {
      // Marque le signal comme arrivé en temps réel pour animer sa carte
      // (uniquement si on connaît son id, sinon on se contente du refresh).
      if (payload?.signalId) {
        liveArrivalsRef.current.add(payload.signalId)
        setLiveArrivals(new Set(liveArrivalsRef.current))
        // Chaque nouveau signal génère sa sonnerie sur l'appareil.
        playForType("signal")
        // Nettoie le flag d'animation après la transition visuelle
        setTimeout(() => {
          liveArrivalsRef.current.delete(payload.signalId as string)
          setLiveArrivals(new Set(liveArrivalsRef.current))
        }, 1600)
      } else {
        playForType("signal")
      }
      // Refresh la vue courante ; le nouveau signal apparaîtra s'il correspond
      // au filtre actif (un signal fraîchement publié est "non lu").
      fetchSignals(1, false)
    })
    return off
  }, [subscribe, fetchSignals, playForType])

  // Replay au (re)connect : comblé la fenêtre de perte d'event (worker WS
  // indisponible au moment d'un PUBLISH Redis). On demande les signaux
  // publiés depuis le plus récent déjà affiché.
  // On garde le timestamp du signal le plus récent dans une ref pour éviter
  // de remettre signals dans les deps (sinon boucle infinie avec fetchSignals).
  const latestSignalTs = useRef<string>(new Date(Date.now() - 60_000).toISOString())
  const latest = signals
    .map((s) => new Date(s.publishedAt || s.createdAt).getTime())
    .filter((t) => !isNaN(t))
  latestSignalTs.current = latest.length
    ? new Date(Math.max(...latest)).toISOString()
    : new Date(Date.now() - 60_000).toISOString()

  useEffect(() => {
    const sock = socket.current
    if (!sock) return
    const onConnect = () => {
      sock.emit("signal:resync", {
        since: latestSignalTs.current,
      })
    }
    sock.on("connect", onConnect)
    return () => {
      sock.off("connect", onConnect)
    }
  }, [socket])

  // Pas de refresh automatique au retour d'onglet — ça cassait la navigation.

  const handleLoadMore = () => {
    if (pagination && pagination.page < pagination.totalPages) {
      fetchSignals(pagination.page + 1, true)
    }
  }

  const handleRefresh = () => {
    fetchSignals(1, false)
  }

  const groupedFiltered = useMemo(() => {
    const groups: Record<string, SignalData[]> = {}
    for (const sig of signals) {
      const group = getDateGroup(sig.publishedAt || sig.createdAt)
      if (!groups[group]) groups[group] = []
      groups[group].push(sig)
    }
    return groups
  }, [signals])

  if (error && signals.length === 0) {
    return (
      <Page gap={6}>
        <PageHeader title="Signaux" />
        <Card className="border-destructive/30">
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
            <Info className="size-10 text-destructive" />
            <p role="alert" className="font-semibold text-destructive">{error}</p>
            <p className="text-sm text-muted-foreground">Si le problème persiste, contactez le support.</p>
            <Button variant="outline" size="sm" onClick={handleRefresh}>
              Réessayer
            </Button>
          </CardContent>
        </Card>
      </Page>
    )
  }

  return (
    <Page gap={6}>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <PageHeader
          title="Signaux"
          actions={
            <ConnectionStatus status={status} onRefresh={handleRefresh} />
          }
        />
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setFilterSheetOpen(true)}
            className="sm:hidden"
          >
            <SlidersHorizontal className="size-4 mr-1.5" />
            Filtres
            {activeFilterCount > 0 && (
              <span className="ml-1.5 size-5 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </Button>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={loading}>
            <RefreshCw className={`size-4 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </Button>
        </div>
      </div>

      {summary && summary.unread > 0 && (
        <Card className="border-primary/10 bg-primary/[0.02]">
          <CardContent className="py-3 px-4 sm:px-5">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs sm:text-sm">
              <div className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-primary animate-pulse shrink-0" />
                <span className="font-medium text-foreground whitespace-nowrap">
                  {summary.unread} non lu{summary.unread > 1 ? "s" : ""}
                </span>
              </div>
              {summary.lastUpdate && (
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground w-full sm:w-auto sm:ml-auto">
                  <Clock className="size-3 shrink-0" />
                  <span className="truncate">Dernière màj : il y a {getTimeAgo(summary.lastUpdate)}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none" />
        <Input
          placeholder="Rechercher dans les signaux…"
          className="pl-9 h-10"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {activePlans.length > 1 && (
        <ScrollableRow label="Filtres par plan">
            <button
              onClick={() => setActivePlanId("all")}
              className={`shrink-0 snap-start px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap min-h-11 md:min-h-[36px] ${
                activePlanId === "all"
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
              }`}
            >
              Tous
            </button>
            {activePlans.map((p) => (
              <button
                key={p.id}
                onClick={() => setActivePlanId(p.id)}
                className={`shrink-0 snap-start px-4 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap min-h-11 md:min-h-[36px] ${
                  activePlanId === p.id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
                }`}
              >
                {p.name}
              </button>
            ))}
        </ScrollableRow>
      )}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <ScrollableRow label="Statut des signaux">
          {STATUS_OPTIONS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilters((prev) => ({ ...prev, status: f.key }))}
              aria-pressed={filters.status === f.key}
              className={`shrink-0 snap-start px-3 py-2 text-xs font-medium rounded-full border transition-colors whitespace-nowrap min-h-11 md:min-h-[36px] ${
                filters.status === f.key
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-background text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
              }`}
            >
              {f.label}
            </button>
          ))}
        </ScrollableRow>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={filters.period}
            onValueChange={(v) => setFilters((prev) => ({ ...prev, period: v as SignalFilters["period"] }))}
          >
            <SelectTrigger className="w-40" aria-label="Période">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((p) => (
                <SelectItem key={p.key} value={p.key}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={filters.market}
            onValueChange={(v) => setFilters((prev) => ({ ...prev, market: v as SignalFilters["market"] }))}
          >
            <SelectTrigger className="w-40" aria-label="Marché">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {availableMarkets.map((m) => (
                <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : summary && !summary.group ? (
        <Card className="border-warning/30 bg-warning/5">
          <CardContent className="flex flex-col items-center gap-3 py-16 text-center max-w-lg mx-auto">
            <Radio className="size-10 text-warning" />
            <div className="space-y-1.5">
              <h3 className="font-semibold text-warning">Aucun abonnement actif</h3>
              <p className="text-sm text-muted-foreground">
                Tu n'as actuellement accès à aucun groupe de diffusion.
                Complète ton parcours ou contacte l'administration.
              </p>
            </div>
            <Link href="/onboarding">
              <Button variant="outline" size="sm">Compléter mon onboarding</Button>
            </Link>
          </CardContent>
        </Card>
      ) : signals.length === 0 ? (
        <EmptyState
          icon={Radio}
          title={searchQuery ? "Aucun résultat" : "Aucun signal disponible"}
          description={searchQuery
            ? "Aucun signal ne correspond à ta recherche."
            : "Aucun signal n'a encore été publié pour tes groupes. En attendant, explore ton journal de trading."}
          action={searchQuery ? undefined : { label: "Découvrir le Journal", onClick: () => window.location.href = "/dashboard/journal" }}
        />
      ) : (
        <div className="space-y-8 max-w-3xl xl:max-w-none">
          {Object.entries(groupedFiltered).map(([group, sigs]) => (
            <div key={group} className="space-y-3">
              <div className="flex items-center gap-3">
                <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                  {group}
                </h2>
                <div className="flex-1 h-px bg-border/60" />
                <span className="text-xs text-muted-foreground">{sigs.length} signal{sigs.length > 1 ? "s" : ""}</span>
              </div>
              <div className="grid gap-3 xl:grid-cols-2">
                {sigs.map((sig) => (
                  <SignalCard key={sig.id} signal={sig} justArrived={liveArrivals.has(sig.id)} />
                ))}
              </div>
            </div>
          ))}

          {pagination && pagination.page < pagination.totalPages && (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleLoadMore}
                disabled={loadingMore}
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="size-4 mr-2 animate-spin" />
                    Chargement…
                  </>
                ) : (
                  `Charger plus (${pagination.total - pagination.page * pagination.limit} restants)`
                )}
              </Button>
            </div>
          )}
        </div>
      )}
      <MobileFilterSheet
        open={filterSheetOpen}
        onOpenChange={setFilterSheetOpen}
        filters={filters}
        onApply={setFilters}
        group={summary?.group}
      />
    </Page>
  )
}

function getTimeAgo(dateStr: string): string {
  const now = Date.now()
  const diff = now - new Date(dateStr).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return "quelques secondes"
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h`
  const days = Math.floor(hours / 24)
  return `${days} j`
}
