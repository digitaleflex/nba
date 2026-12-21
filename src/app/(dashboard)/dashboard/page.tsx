import Link from "next/link"
import { redirect } from "next/navigation"
import { getServerSession } from "@nba/lib/get-session"
import { prisma } from "@nba/lib/db"
import { formatSignedPnl } from "@nba/lib/format-currency"
import {Card, CardContent, Badge, Button, Page, PageHeader} from "@nba/design-system"
import { DashboardKpis } from "./components/dashboard-kpis"
import { PushAlertsCard } from "@nba/components/push-alerts-card"
import { getSignalsApi } from "@nba/modules/signals/services/get-signals-api"
import {
  Plus,
  PenLine,
  Radio,
  ArrowRight,
  CalendarCheck,
} from "lucide-react"

export default async function DashboardPage() {
  const session = await getServerSession()
  if (!session) redirect("/login")

  const userId = session.user.id

  let dbUnavailable = false
  let totalTrades = 0
  let totalPnl = 0
  let winRate = 0
  let disciplineStreak = 0
  let lastReflection: { date: Date; rating: number } | null = null

  try {
    const [tradeAgg, streak, reflection, recentTrades] = await Promise.all([
      prisma.trade.aggregate({
        where: { userId, deletedAt: null },
        _count: true,
        _sum: { pnl: true },
      }),
      prisma.streak.findUnique({
        where: { userId_type: { userId, type: "DISCIPLINE_STREAK" } },
      }),
      prisma.dailyReflection.findFirst({
        where: { userId },
        orderBy: { date: "desc" },
        select: { date: true, rating: true },
      }),
      prisma.trade.count({ where: { userId, deletedAt: null, result: "WIN" } }),
    ])

    totalTrades = tradeAgg._count
    totalPnl = Number(tradeAgg._sum.pnl ?? 0)
    winRate = totalTrades > 0 ? Math.round((recentTrades / totalTrades) * 100) : 0
    disciplineStreak = streak?.count ?? 0
    lastReflection = reflection
  } catch {
    dbUnavailable = true
  }

  const kpis = [
    {
      label: "PnL total",
      value: formatSignedPnl(totalPnl),
      iconName: "TrendingUp",
      tone: totalPnl >= 0 ? "text-success" : "text-destructive",
    },
    {
      label: "Taux de réussite",
      value: `${winRate} %`,
      iconName: "Trophy",
      tone: "text-primary",
    },
    {
      label: "Trades",
      value: String(totalTrades),
      iconName: "BookOpen",
      tone: "text-foreground",
    },
    {
      label: "Série discipliné",
      value: `${disciplineStreak} j`,
      iconName: "Flame",
      tone: "text-amber-700 dark:text-amber-400",
    },
  ]

  let latestSignals: Awaited<ReturnType<typeof getSignalsApi>>["signals"] = []
  let newSignalsCount = 0
  try {
    const feed = await getSignalsApi({ limit: 3 })
    latestSignals = feed.signals
    newSignalsCount = feed.summary.new
  } catch {
    // Flux indisponible : on n'empêche pas le tableau de bord de s'afficher.
  }

  return (
    <Page gap={6}>
      <PageHeader
        title="Tableau de bord"
        description="Vue d'ensemble de ton activité de trading."
        actions={
          <>
            <Link href="/dashboard/journal?new=trade">
              <Button size="sm" className="gap-1.5"><Plus className="size-4" /> Trade</Button>
            </Link>
            <Link href="/dashboard/journal?tab=reflections">
              <Button size="sm" variant="outline" className="gap-1.5"><PenLine className="size-4" /> Réflexion</Button>
            </Link>
          </>
        }
      />

      {/* Derniers signaux — en premier pour être visible sans scroll sur mobile */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="label-mono text-muted-foreground flex items-center gap-1.5">
            <Radio className="size-3.5" /> Signaux du jour
          </h2>
          <Link href="/dashboard/signals" className="text-xs font-medium text-primary hover:underline">
            Voir tout{newSignalsCount > 0 ? ` (${newSignalsCount} nouveaux)` : ""}
          </Link>
        </div>
        {latestSignals.length === 0 ? (
          <Card className="border-border">
            <CardContent className="p-4 text-sm text-muted-foreground">
              Aucun signal disponible pour le moment.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {latestSignals.map((signal) => (
              <Link key={signal.id} href={`/dashboard/signals/${signal.id}`}>
                <Card className="border-border hover:border-primary/40 hover:bg-muted/40 transition-colors h-full">
                  <CardContent className="p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {new Date(signal.publishedAt ?? signal.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
                      </span>
                      {signal.audience[0] && (
                        <Badge variant="secondary" className="text-xs px-2 py-0.5">{signal.audience[0]}</Badge>
                      )}
                    </div>
                    <p className="text-sm text-foreground line-clamp-2">{signal.content}</p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </div>

      <PushAlertsCard variant="banner" />

      <DashboardKpis kpis={kpis} dbUnavailable={dbUnavailable} hasTrades={totalTrades > 0} />

      {/* Dernière réflexion + accès signals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="border-border">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <CalendarCheck className="size-4 text-primary" />
              <h3 className="text-sm font-semibold">Dernière réflexion</h3>
            </div>
            {lastReflection ? (
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">
                    {new Date(lastReflection.date).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "long",
                    })}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Note : {lastReflection.rating}/10
                  </p>
                </div>
                <Link href="/dashboard/journal">
                  <Button variant="outline" size="sm" className="gap-1.5">
                    Ouvrir <ArrowRight className="size-4" />
                  </Button>
                </Link>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Aucune réflexion pour l&apos;instant. Commence aujourd&apos;hui&nbsp;!
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </Page>
  )
}
