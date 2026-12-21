"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Tooltip, TooltipTrigger, TooltipContent, Card, CardContent, Button, cn } from "@nba/design-system"
import { AutoRetryCountdown } from "@nba/components/auto-retry-countdown"
import { RefreshCw, HelpCircle, Database, TrendingUp, Trophy, BookOpen, Flame, Tag, Plus } from "lucide-react"

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  TrendingUp,
  Trophy,
  BookOpen,
  Flame,
  Tag,
}

interface KpiDef {
  label: string
  value: string
  iconName: string
  tone: string
}

interface DashboardKpisProps {
  kpis: KpiDef[]
  dbUnavailable: boolean
  /** Nouveau membre sans aucun trade : on montre une seule carte d'amorçage. */
  hasTrades?: boolean
}

export function DashboardKpis({ kpis, dbUnavailable, hasTrades = true }: DashboardKpisProps) {
  const router = useRouter()

  if (dbUnavailable) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-sm text-muted-foreground bg-muted/40 rounded-lg px-3 py-2">
          <Database className="size-4 text-muted-foreground" />
          <span>Données momentanément inaccessibles</span>
          <AutoRetryCountdown
            onRetry={() => router.refresh()}
            label="réessai"
          />
          <button
            type="button"
            onClick={() => router.refresh()}
            className="ml-auto text-xs text-primary hover:text-primary/80 font-medium flex items-center gap-1"
          >
            <RefreshCw className="size-3" />
            Réessayer
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((kpi) => (
            <Card key={kpi.label} className="border-border">
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="label-mono text-muted-foreground">{kpi.label}</span>
              {(() => { const Icon = iconMap[kpi.iconName]; return Icon ? <Icon className={cn("size-4", kpi.tone)} /> : null })()}
                </div>
                <p className="font-display text-2xl tabular-nums text-muted-foreground flex items-center gap-2">
                  —
                  <Tooltip>
                    <TooltipTrigger>
                      <HelpCircle className="size-4 text-muted-foreground" />
                    </TooltipTrigger>
                    <TooltipContent>
                      Données momentanément inaccessibles — réessai automatique dans quelques secondes
                    </TooltipContent>
                  </Tooltip>
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  if (!hasTrades) {
    return (
      <Card className="border-border">
        <CardContent className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">Commence ton journal</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Enregistre ton premier trade pour débloquer tes statistiques.
            </p>
          </div>
          <Link href="/dashboard/journal?new=trade" className="shrink-0">
            <Button size="sm" className="gap-1.5">
              <Plus className="size-4" /> Nouveau trade
            </Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {kpis.map((kpi) => (
        <Card key={kpi.label} className="border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="label-mono text-muted-foreground">{kpi.label}</span>
              {(() => { const Icon = iconMap[kpi.iconName]; return Icon ? <Icon className={cn("size-4", kpi.tone)} /> : null })()}
            </div>
            <p className={cn("font-display text-2xl tabular-nums", kpi.tone)}>{kpi.value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
