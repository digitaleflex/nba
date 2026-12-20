import { describe, expect, it } from "vitest"
import { escapeHtml, remainingDays, upcomingAlertBucket } from "./access-expiration"

const now = new Date("2026-01-01T03:30:00.000Z")
const inDays = (d: number) => new Date(now.getTime() + d * 86_400_000)

describe("access-expiration (#311)", () => {
  it("remainingDays renvoie les jours restants (négatif si expiré)", () => {
    expect(remainingDays(inDays(2), now)).toBe(2)
    expect(remainingDays(inDays(-1), now)).toBe(-1)
  })

  it("alerte admin J-3 entre 48 h et 72 h", () => {
    expect(upcomingAlertBucket(inDays(3), now)).toBe(3)
    expect(upcomingAlertBucket(inDays(2.5), now)).toBe(3)
    expect(upcomingAlertBucket(inDays(2), now)).toBeNull()
  })

  it("alerte admin J-1 entre 0 et 24 h", () => {
    expect(upcomingAlertBucket(inDays(1), now)).toBe(1)
    expect(upcomingAlertBucket(inDays(0.5), now)).toBe(1)
    expect(upcomingAlertBucket(inDays(0), now)).toBeNull()
    expect(upcomingAlertBucket(inDays(-0.1), now)).toBeNull()
  })

  it("escapeHtml neutralise les caractères dangereux", () => {
    expect(escapeHtml(`<b>"x"&'y'</b>`)).toBe("&lt;b&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/b&gt;")
  })
})
