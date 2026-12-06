import { describe, it, expect } from "vitest"
import {
  DEFAULT_PNL_CURRENCY,
  formatPnl,
  formatSignedPnl,
  resolvePnlCurrency,
} from "./format-currency"

describe("resolvePnlCurrency", () => {
  it("retourne XOF par défaut (offre vendue en FCFA)", () => {
    expect(DEFAULT_PNL_CURRENCY).toBe("XOF")
    expect(resolvePnlCurrency()).toBe("XOF")
    expect(resolvePnlCurrency(undefined, null, "", "  ")).toBe("XOF")
  })

  it("privilégie la devise explicite (devise du compte)", () => {
    expect(resolvePnlCurrency("EUR")).toBe("EUR")
    expect(resolvePnlCurrency("usd")).toBe("USD")
    expect(resolvePnlCurrency("", "EUR")).toBe("EUR")
  })

  it("normalise les alias FCFA historiques", () => {
    expect(resolvePnlCurrency("F CFA")).toBe("XOF")
    expect(resolvePnlCurrency("fcfa")).toBe("XOF")
  })
})

describe("formatPnl", () => {
  it("formate en XOF par défaut sans planter", () => {
    const out = formatPnl(1234)
    expect(out).toContain("234")
    expect(out).toMatch(/CFA|XOF/)
    expect(out).not.toContain("€")
  })

  it("formate en EUR / USD quand précisé", () => {
    expect(formatPnl(10, "EUR")).toContain("€")
    expect(formatPnl(10, "USD")).toMatch(/\$|USD/)
  })

  it("respecte le nombre de décimales demandé", () => {
    expect(formatPnl(10.567, "EUR", 2)).toContain("10,57")
    expect(formatPnl(10.567, "XOF", 0)).not.toContain("10,57")
  })

  it("ne plante jamais (code invalide → repli texte)", () => {
    expect(() => formatPnl(10, "NOPE")).not.toThrow()
    expect(formatPnl(10, "NOPE")).toContain("10")
  })
})

describe("formatSignedPnl", () => {
  it("préfixe les gains par + mais pas les pertes", () => {
    expect(formatSignedPnl(5)).toMatch(/^\+/)
    expect(formatSignedPnl(-5)).not.toMatch(/^\+/)
    expect(formatSignedPnl(0)).not.toMatch(/^\+/)
  })
})
