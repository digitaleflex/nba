import type { TimelineEvent } from "@nba/lib/security/incident-timeline"

type EventRow = {
  id: string
  userId: string
  type: string
  severity: string
  riskScore: number
  ipAddress: string | null
  sessionId: string | null
  details: unknown
  createdAt: Date
  user?: { name: string | null; email: string } | null
}

/** Normalise une ligne Prisma SecurityEvent pour la timeline / corrélation. */
export function toTimelineEvent(e: EventRow): TimelineEvent {
  return {
    id: e.id,
    userId: e.userId,
    type: e.type,
    severity: e.severity,
    riskScore: e.riskScore,
    ipAddress: e.ipAddress,
    sessionId: e.sessionId,
    acknowledged: Boolean((e.details as Record<string, unknown> | null)?.acknowledgedAt),
    createdAt: e.createdAt.toISOString(),
    user: e.user ? { name: e.user.name ?? "", email: e.user.email } : null,
  }
}
