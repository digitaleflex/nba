/**
 * Lit la première ligne d'un signal pour en tirer un en-tête de « ticket » :
 * sens (achat/vente), actif et prix d'entrée. Le reste du texte est conservé tel quel.
 * Ne devine rien : si la ligne ne commence pas par un sens reconnu, renvoie null.
 */
export interface SignalHeadline {
  side: "BUY" | "SELL"
  symbol: string
  entry: string | null
  rest: string
}

const SIDES: Record<string, "BUY" | "SELL"> = {
  BUY: "BUY", ACHAT: "BUY", ACHETER: "BUY", LONG: "BUY",
  SELL: "SELL", VENTE: "SELL", VENDRE: "SELL", SHORT: "SELL",
}

const RE = /^\s*\**\s*(BUY|SELL|ACHAT|ACHETER|VENTE|VENDRE|LONG|SHORT)\b\s*(?:LIMIT|STOP|MARKET)?\s+([A-Z][A-Z0-9./-]{1,14})\b\s*(?:(?:@|à|a|at)\s*([0-9]+(?:[.,][0-9]+)?))?\s*\**\s*$/i

export function parseSignalHeadline(content: string): SignalHeadline | null {
  if (!content) return null
  const nl = content.indexOf("\n")
  const first = nl === -1 ? content : content.slice(0, nl)
  const m = RE.exec(first)
  if (!m) return null
  return {
    side: SIDES[m[1].toUpperCase()],
    symbol: m[2].toUpperCase(),
    entry: m[3] ? m[3].replace(",", ".") : null,
    rest: nl === -1 ? "" : content.slice(nl + 1).replace(/^\s*\n/, ""),
  }
}
