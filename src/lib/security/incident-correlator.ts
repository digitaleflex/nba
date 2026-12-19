/**
 * Corrélation d'alertes en incidents (#215).
 *
 * Contrairement à la timeline (#214) qui regroupe par utilisateur, on détecte
 * ici des motifs d'attaque connus sur une fenêtre glissante :
 * - Force brute : ≥ 5 échecs/blocages depuis la même IP en 15 min
 * - Détournement de session : au moins un SESSION_HIJACK_DETECTED
 * - Voyage impossible : IMPOSSIBLE_TRAVEL_DETECTED / LOGIN_NEW_LOCATION en rafale
 * - Prise de compte : ≥ 3 échecs puis un succès, ou 2FA/mot de passe modifié
 *   puis un succès.
 *
 * Fonction pure, testée dans `incident-correlator.test.ts`. Un même événement
 * peut appartenir à plusieurs incidents (motifs différents).
 */

import type { TimelineEvent } from "./incident-timeline"

export type IncidentKind = "BRUTE_FORCE" | "SESSION_HIJACK" | "IMPOSSIBLE_TRAVEL" | "ACCOUNT_TAKEOVER"

export type CorrelatedIncident = {
  id: string
  kind: IncidentKind
  title: string
  severity: string
  userId: string | null
  user: { name: string; email: string } | null
  ipAddress: string | null
  startAt: string
  endAt: string
  eventCount: number
  acknowledgedCount: number
  status: "open" | "closed"
  events: TimelineEvent[]
}

type Rule = {
  kind: IncidentKind
  title: string
  severity: string
  windowMinutes: number
  types: string[]
  key: (e: TimelineEvent) => string | null
  isIncident: (events: TimelineEvent[]) => boolean
}

const FAILURE_TYPES = ["LOGIN_FAILED", "LOGIN_BLOCKED", "RATE_LIMIT_EXCEEDED"]
const SENSITIVE_CHANGES = ["TWOFA_DISABLED", "PASSWORD_CHANGED", "PASSWORD_RESET", "DEVICE_REGISTERED"]

const RULES: Rule[] = [
  {
    kind: "BRUTE_FORCE",
    title: "Force brute",
    severity: "HIGH",
    windowMinutes: 15,
    types: FAILURE_TYPES,
    key: (e) => (e.ipAddress ? `ip:${e.ipAddress}` : null),
    isIncident: (events) => events.length >= 5,
  },
  {
    kind: "SESSION_HIJACK",
    title: "Détournement de session",
    severity: "CRITICAL",
    windowMinutes: 30,
    types: ["SESSION_HIJACK_DETECTED"],
    key: (e) => `user:${e.userId}`,
    isIncident: (events) => events.length >= 1,
  },
  {
    kind: "IMPOSSIBLE_TRAVEL",
    title: "Voyage impossible",
    severity: "HIGH",
    windowMinutes: 60,
    types: ["IMPOSSIBLE_TRAVEL_DETECTED", "LOGIN_NEW_LOCATION"],
    key: (e) => `user:${e.userId}`,
    // Un signal explicite suffit ; les simples connexions depuis un nouveau
    // pays doivent se répéter pour constituer une rafale.
    isIncident: (events) =>
      events.some((e) => e.type === "IMPOSSIBLE_TRAVEL_DETECTED") || events.length >= 2,
  },
  {
    kind: "ACCOUNT_TAKEOVER",
    title: "Prise de compte",
    severity: "CRITICAL",
    windowMinutes: 60,
    types: [...FAILURE_TYPES, "LOGIN_SUCCESS", ...SENSITIVE_CHANGES],
    key: (e) => `user:${e.userId}`,
    isIncident: (events) => {
      const failures = events.filter((e) => FAILURE_TYPES.includes(e.type)).length
      const successes = events.filter((e) => e.type === "LOGIN_SUCCESS").length
      const changes = events.filter((e) => SENSITIVE_CHANGES.includes(e.type)).length
      return successes > 0 && (failures >= 3 || changes >= 1)
    },
  },
]

function splitByGap(list: TimelineEvent[], windowMs: number): TimelineEvent[][] {
  const clusters: TimelineEvent[][] = []
  let current: TimelineEvent[] = []
  let previous = 0
  for (const e of list) {
    const t = Date.parse(e.createdAt)
    if (current.length > 0 && t - previous > windowMs) {
      clusters.push(current)
      current = []
    }
    current.push(e)
    previous = t
  }
  if (current.length > 0) clusters.push(current)
  return clusters
}

function buildIncident(rule: Rule, key: string, events: TimelineEvent[], now: number): CorrelatedIncident {
  const first = events[0]
  const last = events[events.length - 1]
  const windowMs = rule.windowMinutes * 60_000
  return {
    id: `${rule.kind}:${key}:${first.createdAt}`,
    kind: rule.kind,
    title: rule.title,
    severity: rule.severity,
    userId: key.startsWith("user:") ? first.userId : null,
    user: last.user ?? first.user ?? null,
    ipAddress: key.startsWith("ip:") ? key.slice(3) : first.ipAddress,
    startAt: first.createdAt,
    endAt: last.createdAt,
    eventCount: events.length,
    acknowledgedCount: events.filter((e) => e.acknowledged).length,
    status: now - Date.parse(last.createdAt) <= windowMs ? "open" : "closed",
    events,
  }
}

/**
 * Détecte les incidents par motif. `now` est injectable pour tester le
 * statut ouvert/fermé. Résultat trié du plus récent au plus ancien.
 */
export function correlateIncidents(
  events: TimelineEvent[],
  options: { now?: number } = {},
): CorrelatedIncident[] {
  const now = options.now ?? Date.now()
  const incidents: CorrelatedIncident[] = []
  for (const rule of RULES) {
    const buckets = new Map<string, TimelineEvent[]>()
    for (const e of events) {
      if (!rule.types.includes(e.type) || Number.isNaN(Date.parse(e.createdAt))) continue
      const key = rule.key(e)
      if (!key) continue
      const list = buckets.get(key) ?? []
      list.push(e)
      buckets.set(key, list)
    }
    for (const [key, list] of buckets) {
      list.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
      for (const cluster of splitByGap(list, rule.windowMinutes * 60_000)) {
        if (rule.isIncident(cluster)) incidents.push(buildIncident(rule, key, cluster, now))
      }
    }
  }
  return incidents.sort((a, b) => Date.parse(b.endAt) - Date.parse(a.endAt))
}
