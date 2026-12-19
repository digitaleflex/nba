/**
 * Agrégation d'événements de sécurité en incidents (#214).
 *
 * Un incident regroupe les événements d'un même utilisateur séparés par
 * moins de `windowMinutes` d'inactivité (fenêtre glissante). Fonction pure,
 * testée dans `incident-timeline.test.ts`.
 */

export type TimelineEvent = {
  id: string
  userId: string
  type: string
  severity: string
  riskScore: number
  ipAddress: string | null
  sessionId: string | null
  acknowledged: boolean
  createdAt: string
  user?: { name: string; email: string } | null
}

export type Incident = {
  id: string
  userId: string
  user: { name: string; email: string } | null
  startAt: string
  endAt: string
  eventCount: number
  maxSeverity: string
  maxRiskScore: number
  ipAddresses: string[]
  types: string[]
  events: TimelineEvent[]
}

const SEVERITY_RANK: Record<string, number> = {
  INFO: 0,
  WARNING: 1,
  HIGH: 2,
  CRITICAL: 3,
}

export function severityRank(severity: string): number {
  return SEVERITY_RANK[severity] ?? 0
}

function highestSeverity(a: string, b: string): string {
  return severityRank(b) > severityRank(a) ? b : a
}

function buildIncident(userId: string, events: TimelineEvent[]): Incident {
  const first = events[0]
  const last = events[events.length - 1]
  let severity = "INFO"
  let risk = 0
  const ips = new Set<string>()
  const types = new Set<string>()
  for (const e of events) {
    severity = highestSeverity(severity, e.severity)
    risk = Math.max(risk, e.riskScore ?? 0)
    if (e.ipAddress) ips.add(e.ipAddress)
    types.add(e.type)
  }
  return {
    id: `${userId}:${first.createdAt}`,
    userId,
    user: last.user ?? first.user ?? null,
    startAt: first.createdAt,
    endAt: last.createdAt,
    eventCount: events.length,
    maxSeverity: severity,
    maxRiskScore: risk,
    ipAddresses: [...ips],
    types: [...types],
    events,
  }
}

/**
 * Groupe les événements par utilisateur puis par fenêtre d'inactivité.
 * Les incidents sont triés du plus récent au plus ancien.
 */
export function groupIncidents(events: TimelineEvent[], windowMinutes = 30): Incident[] {
  const windowMs = Math.max(1, windowMinutes) * 60_000
  const byUser = new Map<string, TimelineEvent[]>()
  for (const e of events) {
    if (Number.isNaN(Date.parse(e.createdAt))) continue
    const list = byUser.get(e.userId) ?? []
    list.push(e)
    byUser.set(e.userId, list)
  }

  const incidents: Incident[] = []
  for (const [userId, list] of byUser) {
    list.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
    let current: TimelineEvent[] = []
    let previous = 0
    for (const e of list) {
      const t = Date.parse(e.createdAt)
      if (current.length > 0 && t - previous > windowMs) {
        incidents.push(buildIncident(userId, current))
        current = []
      }
      current.push(e)
      previous = t
    }
    if (current.length > 0) incidents.push(buildIncident(userId, current))
  }
  return incidents.sort((a, b) => Date.parse(b.endAt) - Date.parse(a.endAt))
}
