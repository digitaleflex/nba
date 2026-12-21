import type { BreadcrumbSegment } from "@nba/design-system"
import { getAdminNavLocation } from "@nba/config/navigation"

export interface PathMapping {
  pattern: RegExp
  segments: (match: RegExpExecArray | null) => BreadcrumbSegment[]
}

// Libellés de secours pour les chemins admin sans entrée de navigation
// (pages enfants, ex. /admin/security/fraud).
const ADMIN_PATH_LABELS: Record<string, string> = {
  security: "Sécurité",
  fraud: "Anti-fraude",
}

const PATH_MAPPINGS: PathMapping[] = [
  {
    pattern: /^\/dashboard\/signals\/(.+)$/,
    segments: (m) => [
      { label: "Tableau de bord", href: "/dashboard" },
      { label: "Signaux", href: "/dashboard/signals" },
      { label: m?.[1] ?? "Signal" },
    ],
  },
  {
    pattern: /^\/dashboard\/signals$/,
    segments: () => [
      { label: "Tableau de bord", href: "/dashboard" },
      { label: "Signaux" },
    ],
  },
  {
    pattern: /^\/dashboard\/profile$/,
    segments: () => [
      { label: "Tableau de bord", href: "/dashboard" },
      { label: "Profil" },
    ],
  },
  {
    pattern: /^\/dashboard\/notifications$/,
    segments: () => [
      { label: "Tableau de bord", href: "/dashboard" },
      { label: "Notifications" },
    ],
  },
  {
    pattern: /^\/dashboard\/onboarding$/,
    segments: () => [
      { label: "Onboarding" },
    ],
  },
  {
    pattern: /^\/dashboard$/,
    segments: () => [
      { label: "Tableau de bord" },
    ],
  },
]

/**
 * Construit le fil d'Ariane admin depuis la config de navigation
 * (`src/config/navigation.ts`) : section métier puis entrée active.
 * `tab` permet de résoudre les onglets `?tab=` de /admin.
 */
function adminSegments(pathname: string, tab?: string | null): BreadcrumbSegment[] {
  const root: BreadcrumbSegment = {
    label: "Console Admin",
    ...(pathname === "/admin" || pathname === "/admin/" ? {} : { href: "/admin" }),
  }
  const segments: BreadcrumbSegment[] = [root]

  const location = getAdminNavLocation(pathname, tab)
  if (location) {
    const { section, item } = location
    if (section.label && section.label !== item.label) {
      segments.push({ label: section.label })
    }
    if (segments[segments.length - 1]?.label !== item.label) {
      segments.push({ label: item.label })
    }
    return segments
  }

  const rest = pathname.replace(/^\/admin\/?/, "")
  for (const part of rest.split("/").filter(Boolean)) {
    segments.push({ label: ADMIN_PATH_LABELS[part] ?? part })
  }
  return segments
}

export function pathToSegments(pathname: string, tab?: string | null): BreadcrumbSegment[] {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return adminSegments(pathname, tab)
  }
  for (const mapping of PATH_MAPPINGS) {
    const match = mapping.pattern.exec(pathname)
    if (match) {
      return mapping.segments(match)
    }
  }
  return []
}
