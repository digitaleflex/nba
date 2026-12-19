import { describe, expect, it } from "vitest"
import { correlateIncidents } from "./incident-correlator"
import type { TimelineEvent } from "./incident-timeline"

let seq = 0
function ev(overrides: Partial<TimelineEvent>): TimelineEvent {
  seq += 1
  return {
    id: `e${seq}`,
    userId: "u1",
    type: "LOGIN_FAILED",
    severity: "WARNING",
    riskScore: 10,
    ipAddress: "1.2.3.4",
    sessionId: null,
    acknowledged: false,
    createdAt: "2026-01-01T10:00:00.000Z",
    user: { name: "Alice", email: "alice@example.com" },
    ...overrides,
  }
}

function minutes(n: number) {
  return new Date(Date.parse("2026-01-01T10:00:00.000Z") + n * 60_000).toISOString()
}

const now = Date.parse("2026-01-01T10:10:00.000Z")

describe("correlateIncidents (#215)", () => {
  it("détecte une force brute : ≥ 5 échecs de la même IP en 15 min", () => {
    const events = Array.from({ length: 5 }, (_, i) => ev({ createdAt: minutes(i) }))
    const incidents = correlateIncidents(events, { now })
    const brute = incidents.filter((i) => i.kind === "BRUTE_FORCE")
    expect(brute).toHaveLength(1)
    expect(brute[0].eventCount).toBe(5)
    expect(brute[0].ipAddress).toBe("1.2.3.4")
    expect(brute[0].severity).toBe("HIGH")
  })

  it("ne déclenche pas la force brute sous le seuil", () => {
    const events = Array.from({ length: 4 }, (_, i) => ev({ createdAt: minutes(i) }))
    expect(correlateIncidents(events, { now }).filter((i) => i.kind === "BRUTE_FORCE")).toHaveLength(0)
  })

  it("sépare les IPs et les fenêtres", () => {
    const events = [
      ...Array.from({ length: 3 }, (_, i) => ev({ ipAddress: "1.1.1.1", createdAt: minutes(i) })),
      ...Array.from({ length: 3 }, (_, i) => ev({ ipAddress: "1.1.1.1", createdAt: minutes(40 + i) })),
      ...Array.from({ length: 3 }, (_, i) => ev({ ipAddress: "2.2.2.2", createdAt: minutes(i) })),
    ]
    expect(correlateIncidents(events, { now }).filter((i) => i.kind === "BRUTE_FORCE")).toHaveLength(0)
  })

  it("détecte un détournement de session dès un événement", () => {
    const incidents = correlateIncidents([ev({ type: "SESSION_HIJACK_DETECTED", severity: "CRITICAL" })], { now })
    expect(incidents).toHaveLength(1)
    expect(incidents[0].kind).toBe("SESSION_HIJACK")
    expect(incidents[0].severity).toBe("CRITICAL")
  })

  it("détecte un voyage impossible explicite, ou une rafale de connexions", () => {
    const explicit = correlateIncidents([ev({ type: "IMPOSSIBLE_TRAVEL_DETECTED" })], { now })
    expect(explicit.filter((i) => i.kind === "IMPOSSIBLE_TRAVEL")).toHaveLength(1)

    const single = correlateIncidents([ev({ type: "LOGIN_NEW_LOCATION" })], { now })
    expect(single.filter((i) => i.kind === "IMPOSSIBLE_TRAVEL")).toHaveLength(0)

    const burst = correlateIncidents(
      [ev({ type: "LOGIN_NEW_LOCATION", createdAt: minutes(0) }), ev({ type: "LOGIN_NEW_LOCATION", createdAt: minutes(5) })],
      { now },
    )
    expect(burst.filter((i) => i.kind === "IMPOSSIBLE_TRAVEL")).toHaveLength(1)
  })

  it("détecte une prise de compte : ≥ 3 échecs puis un succès", () => {
    const events = [
      ...Array.from({ length: 3 }, (_, i) => ev({ createdAt: minutes(i) })),
      ev({ type: "LOGIN_SUCCESS", severity: "INFO", createdAt: minutes(6) }),
    ]
    const ato = correlateIncidents(events, { now }).filter((i) => i.kind === "ACCOUNT_TAKEOVER")
    expect(ato).toHaveLength(1)
    expect(ato[0].eventCount).toBe(4)
  })

  it("ne déclenche pas la prise de compte avec seulement 2 échecs", () => {
    const events = [
      ev({ createdAt: minutes(0) }),
      ev({ createdAt: minutes(1) }),
      ev({ type: "LOGIN_SUCCESS", createdAt: minutes(2) }),
    ]
    expect(correlateIncidents(events, { now }).filter((i) => i.kind === "ACCOUNT_TAKEOVER")).toHaveLength(0)
  })

  it("détecte une prise de compte après modification sensible + succès", () => {
    const events = [
      ev({ type: "PASSWORD_CHANGED", createdAt: minutes(0) }),
      ev({ type: "LOGIN_SUCCESS", createdAt: minutes(2) }),
    ]
    expect(correlateIncidents(events, { now }).filter((i) => i.kind === "ACCOUNT_TAKEOVER")).toHaveLength(1)
  })

  it("marque les incidents ouverts ou clos selon l'âge", () => {
    const events = Array.from({ length: 5 }, (_, i) => ev({ createdAt: minutes(i) }))
    const fresh = correlateIncidents(events, { now: Date.parse(minutes(10)) })
    expect(fresh[0].status).toBe("open")
    const stale = correlateIncidents(events, { now: Date.parse(minutes(120)) })
    expect(stale[0].status).toBe("closed")
  })

  it("compte les événements traités", () => {
    const events = Array.from({ length: 5 }, (_, i) => ev({ createdAt: minutes(i), acknowledged: i < 2 }))
    const [incident] = correlateIncidents(events, { now })
    expect(incident.acknowledgedCount).toBe(2)
  })

  it("trie du plus récent au plus ancien", () => {
    const incidents = correlateIncidents(
      [
        ev({ type: "SESSION_HIJACK_DETECTED", createdAt: minutes(0) }),
        ev({ type: "SESSION_HIJACK_DETECTED", createdAt: minutes(45) }),
      ],
      { now },
    )
    expect(incidents).toHaveLength(2)
    expect(Date.parse(incidents[0].endAt)).toBeGreaterThan(Date.parse(incidents[1].endAt))
  })

  it("un même événement peut appartenir à deux motifs", () => {
    const events = [
      ...Array.from({ length: 3 }, (_, i) => ev({ createdAt: minutes(i) })),
      ev({ type: "LOGIN_SUCCESS", createdAt: minutes(4) }),
      ev({ createdAt: minutes(5) }),
      ev({ createdAt: minutes(6) }),
    ]
    const incidents = correlateIncidents(events, { now })
    const failedIds = events.filter((e) => e.type === "LOGIN_FAILED").map((e) => e.id)
    const seen = new Set(incidents.flatMap((i) => i.events.map((e) => e.id)))
    expect(failedIds.every((id) => seen.has(id))).toBe(true)
    expect(incidents.map((i) => i.kind).sort()).toEqual(["ACCOUNT_TAKEOVER", "BRUTE_FORCE"])
  })
})
