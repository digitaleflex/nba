import { describe, expect, it } from "vitest"
import { formatDuration } from "./format-duration"

describe("formatDuration (#340)", () => {
  it("formate les secondes et minutes", () => {
    expect(formatDuration(45)).toBe("45 s")
    expect(formatDuration(23 * 60)).toBe("23 min")
  })
  it("formate les heures avec minutes sur 2 chiffres", () => {
    expect(formatDuration(2 * 3600 + 5 * 60)).toBe("2 h 05")
    expect(formatDuration(3600)).toBe("1 h")
  })
  it("formate les jours", () => {
    expect(formatDuration(3 * 86400 + 2 * 3600)).toBe("3 j 02 h")
    expect(formatDuration(86400)).toBe("1 j")
  })
  it("retourne un tiret pour les valeurs invalides", () => {
    expect(formatDuration(null)).toBe("—")
    expect(formatDuration(undefined)).toBe("—")
    expect(formatDuration(NaN)).toBe("—")
    expect(formatDuration(-5)).toBe("—")
  })
})
