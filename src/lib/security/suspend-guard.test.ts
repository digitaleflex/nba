import { describe, expect, it } from "vitest"
import { canSuspendUser } from "./suspend-guard"

describe("canSuspendUser (#229)", () => {
  it("refuse un SUPER_ADMIN", () => {
    const r = canSuspendUser("SUPER_ADMIN")
    expect(r.allowed).toBe(false)
    expect(r.reason).toMatch(/SUPER_ADMIN/)
  })
  it("autorise les autres rôles", () => {
    expect(canSuspendUser("ADMIN").allowed).toBe(true)
    expect(canSuspendUser("MEMBER").allowed).toBe(true)
    expect(canSuspendUser(null).allowed).toBe(true)
  })
})
