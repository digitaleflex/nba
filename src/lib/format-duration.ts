/**
 * Formate une durée en secondes en français (#340).
 *
 * Source unique de vérité pour l'uptime (console développeur + page cache) :
 * - < 60 s : « 45 s »
 * - < 60 min : « 23 min »
 * - < 24 h : « 2 h 05 » (minutes sur 2 chiffres, omises si 0)
 * - >= 24 h : « 3 j 02 h » (heures omises si 0)
 *
 * Valeurs nulles / invalides : « — ».
 */
export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null) return "—"
  const s = Math.floor(Number(totalSeconds))
  if (!Number.isFinite(s) || s < 0) return "—"
  if (s < 60) return `${s} s`
  const minutes = Math.floor(s / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const rest = minutes % 60
    return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, "0")}`
  }
  const days = Math.floor(hours / 24)
  const restH = hours % 24
  return restH === 0 ? `${days} j` : `${days} j ${String(restH).padStart(2, "0")} h`
}
