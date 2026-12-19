import { prisma } from "../db"
import { logger } from "../logger"

const log = logger.child({ module: "playbook-log" })

export type StepStatus = "ok" | "failed" | "skipped"
export type StepResult = {
  order: number
  action: string
  status: StepStatus
  error?: string
}
export type ExecutionStatus = "SUCCESS" | "PARTIAL" | "FAILED"

/** Statut global d'une exécution à partir du résultat de ses étapes. */
export function summarizeStatus(steps: StepResult[]): ExecutionStatus {
  const ok = steps.filter((s) => s.status === "ok").length
  if (steps.length > 0 && ok === steps.length) return "SUCCESS"
  if (ok === 0) return "FAILED"
  return "PARTIAL"
}

/**
 * Persiste une exécution de playbook (#216). Ne lève jamais : une panne de
 * journalisation ne doit pas interrompre la réponse à incident.
 */
export async function logPlaybookExecution(input: {
  playbookId: string
  playbookName: string
  severity?: string | null
  userId?: string | null
  triggeredBy?: string | null
  steps: StepResult[]
  durationMs?: number | null
}) {
  try {
    return await prisma.playbookExecution.create({
      data: {
        playbookId: input.playbookId,
        playbookName: input.playbookName,
        severity: input.severity ?? null,
        userId: input.userId ?? null,
        triggeredBy: input.triggeredBy ?? null,
        status: summarizeStatus(input.steps),
        steps: input.steps,
        durationMs: input.durationMs ?? null,
      },
    })
  } catch (err) {
    log.warn({ err, errorCode: "DATABASE_ERROR", playbookId: input.playbookId }, "Échec journalisation playbook")
    return null
  }
}
