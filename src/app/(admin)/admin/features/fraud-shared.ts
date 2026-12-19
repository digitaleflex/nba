/** Styles et formats partagés par les vues fraude (#214, #215). */

export const SEVERITY_STYLE: Record<string, { label: string; dot: string; text: string; badge: string }> = {
  CRITICAL: { label: "Critique", dot: "bg-destructive", text: "text-destructive", badge: "text-destructive border-destructive/30" },
  HIGH: { label: "Élevée", dot: "bg-orange-500", text: "text-orange-600", badge: "text-orange-600 border-orange-500/30" },
  WARNING: { label: "Moyenne", dot: "bg-amber-500", text: "text-amber-600", badge: "text-amber-600 border-amber-500/30" },
  INFO: { label: "Info", dot: "bg-success", text: "text-success", badge: "text-success border-emerald-500/30" },
}

export function severityStyle(severity: string) {
  return SEVERITY_STYLE[severity] ?? SEVERITY_STYLE.INFO
}

export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
}

export function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
}
