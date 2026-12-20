import { prisma } from "@nba/lib/db"
import { logAuditEvent } from "./audit"
import { invalidatePrefix } from "@nba/lib/cache"
import { accessExpiredEmail } from "@nba/lib/email"
import { sendAdminAlert } from "@nba/lib/security/admin-alert"
import { sendEmailSync } from "./notifications"
import { logger } from "@nba/lib/logger"

const log = logger.child({ module: "access-expiration" })
const DAY_MS = 86_400_000

/** Rôles staff : leurs accès n'expirent jamais automatiquement (décision 26/08). */
const STAFF_ROLES = new Set(["ADMIN", "SUPER_ADMIN"])

export interface UpcomingAccess {
  id: string
  email: string
  planName: string
  expiresAt: string
}

export interface ExpirationResult {
  checked: number
  revoked: number
  byPlan: { planId: string; planName: string; revoked: number }[]
  expired: { id: string; email: string; planName: string; expiresAt: string }[]
  upcoming: { j3: number; j1: number }
}

/** Jours restants (flottant, négatif si expiré). */
export function remainingDays(expiresAt: Date, now: Date): number {
  return (expiresAt.getTime() - now.getTime()) / DAY_MS
}

/**
 * Palier d'alerte admin : J-3 entre 48 h et 72 h, J-1 entre 0 et 24 h.
 * Chaque accès traverse chaque fenêtre une seule fois (cron quotidien).
 */
export function upcomingAlertBucket(expiresAt: Date, now: Date): 3 | 1 | null {
  const days = remainingDays(expiresAt, now)
  if (days > 2 && days <= 3) return 3
  if (days > 0 && days <= 1) return 1
  return null
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string))
}

/**
 * Révoque les `AccessRequest` APPROVED dont la date d'expiration est dépassée.
 * Expiration = (reviewedAt ?? createdAt) + plan.durationDays.
 *
 * Idempotent : ne touche que les statuts APPROVED.
 * Envoie un e-mail d'expiration au membre et des alertes admin J-3/J-1.
 * Journalise un audit event `access.expire`.
 * Invalide les caches concernés.
 * Les comptes staff sont exclus.
 */
export async function expireAccess(opts: {
  triggeredBy?: string
  dryRun?: boolean
  now?: Date
} = {}): Promise<ExpirationResult> {
  const now = opts.now ?? new Date()

  const approved = await prisma.accessRequest.findMany({
    where: { status: "APPROVED" },
    select: {
      id: true,
      createdAt: true,
      reviewedAt: true,
      planId: true,
      plan: { select: { name: true, durationDays: true } },
      user: { select: { email: true, name: true, role: { select: { name: true } } } },
    },
  })

  const expiredIds: string[] = []
  const expiredMeta: ExpirationResult["expired"] = []
  const upcoming: { j3: UpcomingAccess[]; j1: UpcomingAccess[] } = { j3: [], j1: [] }
  const byPlanMap = new Map<string, { planId: string; planName: string; revoked: number }>()
  let checked = 0

  for (const ar of approved) {
    if (STAFF_ROLES.has(ar.user.role?.name ?? "")) continue
    checked++
    const start = ar.reviewedAt ?? ar.createdAt
    const expiresAt = new Date(start.getTime() + ar.plan.durationDays * 86_400_000)

    if (expiresAt.getTime() >= now.getTime()) {
      const bucket = upcomingAlertBucket(expiresAt, now)
      if (bucket) {
        const entry: UpcomingAccess = {
          id: ar.id,
          email: ar.user.email,
          planName: ar.plan.name,
          expiresAt: expiresAt.toISOString().slice(0, 10),
        }
        ;(bucket === 3 ? upcoming.j3 : upcoming.j1).push(entry)
      }
      continue
    }

    expiredIds.push(ar.id)
    expiredMeta.push({
      id: ar.id,
      email: ar.user.email,
      planName: ar.plan.name,
      expiresAt: expiresAt.toISOString().slice(0, 10),
    })
    const entry = byPlanMap.get(ar.planId) ?? {
      planId: ar.planId,
      planName: ar.plan.name,
      revoked: 0,
    }
    entry.revoked++
    byPlanMap.set(ar.planId, entry)
  }

  if (!opts.dryRun && expiredIds.length > 0) {
    await prisma.accessRequest.updateMany({
      where: { id: { in: expiredIds }, status: "APPROVED" },
      data: {
        status: "REVOKED",
        reviewedAt: now,
        notes: "Auto-revoke: expiration automatique (durée du plan dépassée)",
      },
    })

    await logAuditEvent({
      userId: opts.triggeredBy,
      action: "access.expire",
      resourceType: "access_request",
      details: {
        checked,
        revoked: expiredIds.length,
        byPlan: Array.from(byPlanMap.values()),
        upcoming: { j3: upcoming.j3.length, j1: upcoming.j1.length },
      },
    })

    await Promise.all([
      invalidatePrefix("plans"),
      invalidatePrefix("ops"),
      invalidatePrefix("signals:"),
      invalidatePrefix("control-room"),
    ])
  }

  if (!opts.dryRun) {
    // E-mails : un échec d'envoi ne doit jamais faire échouer le cron.
    await Promise.allSettled(
      expiredMeta.map(async (e) => {
        const template = accessExpiredEmail(
          { name: e.email.split("@")[0], email: e.email },
          e.planName,
          e.expiresAt,
        )
        await sendEmailSync(e.email, template.subject, template.html, { templateName: "accessExpiredEmail" })
      }),
    )

    for (const [bucket, list] of [[3, upcoming.j3], [1, upcoming.j1]] as const) {
      if (list.length === 0) continue
      const rows = list
        .map((a) => `<li>${escapeHtml(a.email)} — ${escapeHtml(a.planName)} (expire le ${escapeHtml(a.expiresAt)})</li>`)
        .join("")
      try {
        await sendAdminAlert(
          `[Accès] ${list.length} accès expirent dans ${bucket} jour${bucket > 1 ? "s" : ""}`,
          `<p>Accès approuvés arrivant à échéance :</p><ul>${rows}</ul><p>Anticipez le réabonnement si nécessaire.</p>`,
        )
      } catch (err) {
        log.warn({ err, errorCode: "INTEGRATION_ERROR" }, "Échec alerte admin expiration")
      }
    }
  }

  return {
    checked,
    revoked: expiredIds.length,
    byPlan: Array.from(byPlanMap.values()),
    expired: expiredMeta,
    upcoming: { j3: upcoming.j3.length, j1: upcoming.j1.length },
  }
}
