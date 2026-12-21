"use client"

import { useMemo, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  Button,
} from "@nba/design-system"
import { SlidersHorizontal, X } from "lucide-react"
import {
  DEFAULT_FILTERS,
  MARKET_OPTIONS,
  PERIOD_OPTIONS,
  STATUS_OPTIONS,
  countActiveFilters,
  type SignalFilters,
} from "./signal-filters"

interface MobileFilterSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  filters: SignalFilters
  onApply: (filters: SignalFilters) => void
  group?: string | null
}

export function MobileFilterSheet({
  open,
  onOpenChange,
  filters,
  onApply,
  group = null,
}: MobileFilterSheetProps) {
  const [tempFilters, setTempFilters] = useState<SignalFilters>(filters)

  const handleOpenChange = (next: boolean) => {
    // Réaligne la sélection sur les filtres actifs à chaque ouverture,
    // sans effet ni setState dans un effet.
    if (next) setTempFilters(filters)
    onOpenChange(next)
  }

  const availableMarkets = useMemo(() => {
    if (!group || group === "Tous les signaux") return MARKET_OPTIONS
    const groupStr = group.toLowerCase()
    const hasForex = groupStr.includes("forex")
    const hasDeriv = groupStr.includes("deriv")
    return MARKET_OPTIONS.filter((m) => {
      if (m.key === "forex" && !hasForex) return false
      if (m.key === "indices" && !hasDeriv) return false
      if (m.key === "forex+indices" && (!hasForex || !hasDeriv)) return false
      return true
    })
  }, [group])

  const handleApply = () => {
    onApply(tempFilters)
    onOpenChange(false)
  }

  const activeCount = countActiveFilters(tempFilters)

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="bottom-0 top-auto left-0 right-0 translate-x-0 translate-y-0 rounded-t-md rounded-b-none max-w-full sm:max-w-sm data-open:slide-in-from-bottom data-closed:slide-out-to-bottom"
        showCloseButton={false}
      >
        <DialogHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b border-border">
          <DialogTitle className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-primary" />
            Filtres
            {activeCount > 0 && (
              <span className="size-5 rounded-full bg-primary text-primary-foreground text-xs font-bold flex items-center justify-center">
                {activeCount}
              </span>
            )}
          </DialogTitle>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onOpenChange(false)}
            className="rounded-full"
            aria-label="Fermer le filtre"
          >
            <X className="size-4" />
          </Button>
        </DialogHeader>

        <div className="space-y-5 py-4 max-h-[50vh] overflow-y-auto" role="region" aria-label="Options de filtre" tabIndex={0}>
          <FilterGroup
            label="Statut"
            options={STATUS_OPTIONS}
            value={tempFilters.status}
            onChange={(status) => setTempFilters((prev) => ({ ...prev, status }))}
          />
          <FilterGroup
            label="Période"
            options={PERIOD_OPTIONS}
            value={tempFilters.period}
            onChange={(period) => setTempFilters((prev) => ({ ...prev, period }))}
          />
          <FilterGroup
            label="Marché"
            options={availableMarkets}
            value={tempFilters.market}
            onChange={(market) => setTempFilters((prev) => ({ ...prev, market }))}
          />
        </div>

        <DialogFooter className="flex flex-row gap-3 pt-4 border-t border-border">
          <Button
            variant="outline"
            onClick={() => setTempFilters(DEFAULT_FILTERS)}
            disabled={activeCount === 0}
            className="flex-1"
          >
            Réinitialiser
          </Button>
          <Button onClick={handleApply} className="flex-1">
            Appliquer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FilterGroup<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { key: T; label: string }[]
  value: T
  onChange: (value: T) => void
}) {
  return (
    <div className="space-y-2.5">
      <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{label}</h3>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.key}
            onClick={() => onChange(option.key)}
            aria-pressed={value === option.key}
            className={`px-3 py-2 text-sm font-medium rounded-lg border transition-all duration-150 ${
              value === option.key
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-background text-muted-foreground border-border hover:border-primary/40 hover:text-foreground"
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
