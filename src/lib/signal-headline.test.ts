import { describe, it, expect } from "vitest"
import { parseSignalHeadline } from "./signal-headline"

describe("parseSignalHeadline", () => {
  it("lit sens, actif et entrée", () => {
    expect(parseSignalHeadline("BUY XAUUSD @ 2385.50\nSL 2378 / TP 2392")).toEqual({
      side: "BUY", symbol: "XAUUSD", entry: "2385.50", rest: "SL 2378 / TP 2392",
    })
  })
  it("accepte le français, la virgule et l'absence de prix", () => {
    expect(parseSignalHeadline("Vente eurusd à 1,0842")?.entry).toBe("1.0842")
    expect(parseSignalHeadline("**SELL GBPJPY**\nTP 190")).toMatchObject({ side: "SELL", symbol: "GBPJPY", entry: null, rest: "TP 190" })
  })
  it("ne devine pas sur un texte libre", () => {
    expect(parseSignalHeadline("Point marché du jour : prudence sur l'or")).toBeNull()
    expect(parseSignalHeadline("")).toBeNull()
  })
})
