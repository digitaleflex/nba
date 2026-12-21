import { normalizeAction } from "./actions"
import type { AuditEvent } from "./types"

/**
 * Logique pure de la « Vue Journée » d'audit : mise en ordre chronologique,
 * enrichissement des métadonnées (navigateur, OS, appareil) et regroupement
 * des événements en sessions.
 *
 * Le schéma `AuditLog` ne stocke pas de `sessionId` : une session est donc
 * reconstruite de façon déterministe à partir des événements :
 *  - un événement `session.login` ouvre une nouvelle session ;
 *  - un événement de déconnexion (`session.logout`) la referme ;
 *  - une inactivité supérieure au seuil (30 min par défaut) la referme aussi.
 * Aucune donnée n'est inventée : seuls `createdAt`, `action`, `ipAddress` et
 * `userAgent` déjà renvoyés par `/api/admin/audit-logs` sont utilisés.
 */

/** Inactivité au-delà de laquelle deux événements appartiennent à deux sessions. */
export const DEFAULT_SESSION_IDLE_MS = 30 * 60 * 1000

export interface UserAgentInfo {
  browser: string | null
  os: string | null
  device: string | null
}

export interface TimelineEvent extends AuditEvent {
  timestamp: number
  isLogin: boolean
  isLoginFailed: boolean
  isLogout: boolean
  agent: UserAgentInfo
}

export interface TimelineSession {
  /** Identifiant stable dérivé du premier événement de la session. */
  id: string
  events: TimelineEvent[]
  startedAt: string
  endedAt: string
  durationMs: number
  ipAddresses: string[]
  browsers: string[]
  hasLogin: boolean
  hasFailedLogin: boolean
  endedByLogout: boolean
}

export interface GroupSessionsOptions {
  idleMs?: number
}

function timestampOf(event: AuditEvent): number {
  const value = Date.parse(event.createdAt)
  return Number.isNaN(value) ? 0 : value
}

/**
 * Parse un User-Agent en informations lisibles. Volontairement heuristique et
 * tolérant : retourne `null` pour un champ qu'il ne sait pas identifier.
 */
export function parseUserAgent(userAgent: string | null | undefined): UserAgentInfo {
  if (!userAgent) return { browser: null, os: null, device: null }
  const ua = userAgent

  // L'ordre compte : Edge/Opera contiennent aussi « Chrome », Chrome contient « Safari ».
  let browser: string | null = null
  if (/Edg[eA]?\//.test(ua)) browser = "Edge"
  else if (/OPR\/|Opera/.test(ua)) browser = "Opera"
  else if (/Firefox\//.test(ua)) browser = "Firefox"
  else if (/Chrome\/|CriOS\//.test(ua)) browser = "Chrome"
  else if (/Safari\//.test(ua)) browser = "Safari"

  let os: string | null = null
  if (/Windows/.test(ua)) os = "Windows"
  else if (/Android/.test(ua)) os = "Android"
  else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS"
  else if (/Mac OS X|Macintosh/.test(ua)) os = "macOS"
  else if (/Linux/.test(ua)) os = "Linux"

  let device: string | null = null
  if (/iPad|Tablet/.test(ua)) device = "Tablette"
  else if (/Mobile|Android|iPhone/.test(ua)) device = "Mobile"
  else device = "Ordinateur"

  return { browser, os, device }
}

function classify(action: string): { isLogin: boolean; isLoginFailed: boolean; isLogout: boolean } {
  const key = normalizeAction(action).toLowerCase()
  return {
    isLogin: key === "session.login" || key === "login_success",
    isLoginFailed: key === "session.login_failed" || key === "login_failed",
    isLogout: key === "session.logout" || key === "session.logged_out" || key === "logout",
  }
}

/** Enrichit un événement et le trie de façon stable (timestamp puis id). */
export function toAscendingEvents(events: AuditEvent[]): TimelineEvent[] {
  return events
    .map((event) => ({
      ...event,
      timestamp: timestampOf(event),
      ...classify(event.action),
      agent: parseUserAgent(event.userAgent),
    }))
    .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id))
}

function unique(values: (string | null)[]): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v)))]
}

function finalizeSession(events: TimelineEvent[]): TimelineSession {
  const first = events[0]
  const last = events[events.length - 1]
  return {
    id: `session-${first.id}`,
    events,
    startedAt: first.createdAt,
    endedAt: last.createdAt,
    durationMs: Math.max(0, last.timestamp - first.timestamp),
    ipAddresses: unique(events.map((e) => e.ipAddress)),
    browsers: unique(events.map((e) => e.agent.browser)),
    hasLogin: events.some((e) => e.isLogin),
    hasFailedLogin: events.some((e) => e.isLoginFailed),
    endedByLogout: last.isLogout,
  }
}

/**
 * Regroupe des événements en sessions chronologiques (connexion → déconnexion,
 * ou inactivité). La liste retournée est ascendante et chaque session garde
 * l'ordre interne de ses événements.
 */
export function groupIntoSessions(
  events: AuditEvent[],
  options: GroupSessionsOptions = {},
): TimelineSession[] {
  const idleMs = options.idleMs ?? DEFAULT_SESSION_IDLE_MS
  const sorted = toAscendingEvents(events)
  const sessions: TimelineSession[] = []
  let current: TimelineEvent[] = []

  const flush = () => {
    if (current.length > 0) {
      sessions.push(finalizeSession(current))
      current = []
    }
  }

  for (const event of sorted) {
    const previous = current[current.length - 1]
    const gap = previous ? event.timestamp - previous.timestamp : 0
    // Un login démarre une session, sauf s'il est le tout premier événement
    // d'une session encore vide ; une inactivité prolongée aussi.
    const startsNew = previous !== undefined && (event.isLogin || gap > idleMs)

    if (startsNew) flush()
    current.push(event)
    if (event.isLogout) flush()
  }
  flush()

  return sessions
}

/** Formate une durée en libellé court : « 0 s », « 45 s », « 3 min », « 2 h 15 ». */
export function formatDuration(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return "0 s"
  const totalSeconds = Math.round(durationMs / 1000)
  if (totalSeconds < 60) return `${totalSeconds} s`
  const minutes = Math.floor(totalSeconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest === 0 ? `${hours} h` : `${hours} h ${String(rest).padStart(2, "0")}`
}

/** Formate une heure locale courte (HH:MM) pour l'axe de la timeline. */
export function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return "—"
  return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })
}
