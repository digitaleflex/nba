/**
 * Formateur PnL multi-devise (#422).
 *
 * Source de la devise (chaîne de fallback) :
 *   1. devise explicite passée par l'appelant (prop `currency`, futur champ
 *      « devise du compte de trading » du membre) ;
 *   2. sinon {@link DEFAULT_PNL_CURRENCY} = "XOF" (l'offre est vendue en
 *      FCFA ; le schéma Prisma ne stocke aujourd'hui aucune devise par
 *      membre — ni sur `User`, ni sur `Trade` — seule `SubscriptionPlan`
 *      porte une devise, réservée à la facturation).
 *
 * Quand un champ devise membre existera, il suffira de le passer en premier
 * argument de `resolvePnlCurrency` / `formatPnl` / `formatSignedPnl`.
 */

/** Devise de repli du PnL : le FCFA, devise de vente de l'offre. */
export const DEFAULT_PNL_CURRENCY = "XOF"

/** Devises proposées pour un futur champ « devise du compte » (#422). */
export const SUPPORTED_PNL_CURRENCIES = ["XOF", "EUR", "USD"] as const

const CURRENCY_ALIASES: Record<string, string> = {
  "F CFA": "XOF",
  "FCFA": "XOF",
  "F.CFA": "XOF",
  "F CFA (XOF)": "XOF",
  "CFA": "XOF",
  "F XOF": "XOF",
  "XOF": "XOF",
}

function normalize(code: string): string {
  const key = String(code ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase()
  return CURRENCY_ALIASES[key] ?? key
}

/**
 * Résout la devise à afficher : premier candidat non vide (normalisé),
 * sinon "XOF". N'importe quel code ISO reste accepté tel quel ;
 * `Intl.NumberFormat` lèvera pour les codes invalides, rattrapé par
 * `formatPnl` / `formatSignedPnl`.
 */
export function resolvePnlCurrency(
  ...candidates: Array<string | null | undefined>
): string {
  for (const candidate of candidates) {
    if (candidate == null) continue
    const code = normalize(candidate)
    if (code) return code
  }
  return DEFAULT_PNL_CURRENCY
}

function formatWith(code: string, amount: number, digits: number): string {
  try {
    return new Intl.NumberFormat("fr-FR", {
      style: "currency",
      currency: code,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount)
  } catch {
    return `${amount} ${code}`.trim()
  }
}

/** Monte un montant PnL dans la devise résolue (défaut : XOF, 0 décimales). */
export function formatPnl(
  amount: number | string | null | undefined,
  currency?: string | null,
  digits = 0,
): string {
  const code = resolvePnlCurrency(currency)
  return formatWith(code, Number(amount ?? 0), digits)
}

/** Comme `formatPnl`, avec un préfixe "+" explicite pour les gains. */
export function formatSignedPnl(
  amount: number | string | null | undefined,
  currency?: string | null,
  digits = 0,
): string {
  const n = Number(amount ?? 0)
  const formatted = formatPnl(n, currency, digits)
  return n > 0 ? `+${formatted}` : formatted
}
