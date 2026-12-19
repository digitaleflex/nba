import { describe, expect, it } from "vitest"
import { summarizeStatus, type StepResult } from "./playbook-log"

function step(status: StepResult["status"]): StepResult {
  return { order: 1, action: "NOTIFY_ADMIN", status }
}

describe("summarizeStatus (#216)", () => {
  it("SUCCESS quand toutes les étapes réussissent", () => {
    expect(summarizeStatus([step("ok"), step("ok")])).toBe("SUCCESS")
  })
  it("PARTIAL quand certaines étapes échouent", () => {
    expect(summarizeStatus([step("ok"), step("failed")])).toBe("PARTIAL")
  })
  it("FAILED quand aucune étape ne réussit", () => {
    expect(summarizeStatus([step("failed"), step("skipped")])).toBe("FAILED")
  })
  it("FAILED sans étape", () => {
    expect(summarizeStatus([])).toBe("FAILED")
  })
})
