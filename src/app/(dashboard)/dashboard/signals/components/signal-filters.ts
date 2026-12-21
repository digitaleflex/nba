/**
 * Filtres de la liste des signaux (#332), partagés entre la vue desktop
 * et la feuille de filtres mobile : un statut, une période et un marché,
 * combinables, sans emoji.
 */
export type SignalStatus = "all" | "unread" | "favorite" | "taken" | "archive"
export type SignalPeriod = "all" | "today" | "week"
export type SignalMarket = "all" | "forex" | "indices" | "forex+indices"

export interface SignalFilters {
  status: SignalStatus
  period: SignalPeriod
  market: SignalMarket
}

export const DEFAULT_FILTERS: SignalFilters = { status: "all", period: "all", market: "all" }

export const STATUS_OPTIONS: { key: SignalStatus; label: string }[] = [
  { key: "all", label: "Tous" },
  { key: "unread", label: "Non lus" },
  { key: "favorite", label: "Favoris" },
  { key: "taken", label: "Tradés" },
  { key: "archive", label: "Archivés" },
]

export const PERIOD_OPTIONS: { key: SignalPeriod; label: string }[] = [
  { key: "all", label: "Toute période" },
  { key: "today", label: "Aujourd'hui" },
  { key: "week", label: "Cette semaine" },
]

export const MARKET_OPTIONS: { key: SignalMarket; label: string }[] = [
  { key: "all", label: "Tous marchés" },
  { key: "forex", label: "Forex" },
  { key: "indices", label: "Deriv" },
  { key: "forex+indices", label: "Forex + Deriv" },
]

export function countActiveFilters(filters: SignalFilters): number {
  return [filters.status, filters.period, filters.market].filter((v) => v !== "all").length
}
