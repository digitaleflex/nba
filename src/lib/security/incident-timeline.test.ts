import { describe, expect, it } from "vitest"
import { groupIncidents, severityRank, type TimelineEvent } from "./incident-timeline"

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

describe("groupIncidents (#214)", () => {
  it("regroupe les événements d'un même utilisateur dans la fenêtre", () => {
    const incidents = groupIncidents([
      ev({ createdAt: "2026-01-01T10:00:00.000Z" }),
      ev({ createdAt: "2026-01-01T10:20:00.000Z" }),
      ev({ createdAt: "2026-01-01T10:45:00.000Z" }),
    ])
    expect(incidents).toHaveLength(1)
    expect(incidents[0].eventCount).toBe(3)
    expect(incidents[0].startAt).toBe("2026-01-01T10:00:00.000Z")
    expect(incidents[0].endAt).toBe("2026-01-01T10:45:00.000Z")
  })

  it("sépare en deux incidents au-delà de la fenêtre", () => {
    const incidents = groupIncidents([
      ev({ createdAt: "2026-01-01T10:00:00.000Z" }),
      ev({ createdAt: "2026-01-01T11:00:00.000Z" }),
    ])
    expect(incidents).toHaveLength(2)
  })

  it("la fenêtre est glissante depuis le dernier événement", () => {
    // 40 min entre le 1er et le 2e mais 20 min entre le 2e et le 3e
    const incidents = groupIncidents(
      [
        ev({ createdAt: "2026-01-01T10:00:00.000Z" }),
        ev({ createdAt: "2026-01-01T10:40:00.000Z" }),
        ev({ createdAt: "2026-01-01T11:00:00.000Z" }),
      ],
      30,
    )
    expect(incidents.map((i) => i.eventCount)).toEqual([2, 1])
  })

  it("ne mélange pas les utilisateurs", () => {
    const incidents = groupIncidents([
      ev({ userId: "u1", createdAt: "2026-01-01T10:00:00.000Z" }),
      ev({ userId: "u2", createdAt: "2026-01-01T10:01:00.000Z" }),
    ])
    expect(incidents).toHaveLength(2)
  })

  it("agrège sévérité max, score max, IPs et types", () => {
    const [incident] = groupIncidents([
      ev({ severity: "WARNING", riskScore: 20, ipAddress: "1.1.1.1", type: "LOGIN_FAILED" }),
      ev({ severity: "CRITICAL", riskScore: 90, ipAddress: "2.2.2.2", type: "SESSION_HIJACK_DETECTED" }),
      ev({ severity: "HIGH", riskScore: 50, ipAddress: "2.2.2.2", type: "DEVICE_BLOCKED" }),
    ])
    expect(incident.maxSeverity).toBe("CRITICAL")
    expect(incident.maxRiskScore).toBe(90)
    expect(incident.ipAddresses).toEqual(["1.1.1.1", "2.2.2.2"])
    expect(incident.types.sort()).toEqual(["DEVICE_BLOCKED", "LOGIN_FAILED", "SESSION_HIJACK_DETECTED"])
  })

  it("trie les incidents du plus récent au plus ancien", () => {
    const incidents = groupIncidents([
      ev({ userId: "vieux", createdAt: "2026-01-01T08:00:00.000Z" }),
      ev({ userId: "recent", createdAt: "2026-01-01T12:00:00.000Z" }),
    ])
    expect(incidents.map((i) => i.userId)).toEqual(["recent", "vieux"])
  })

  it("ignore les dates invalides", () => {
    const incidents = groupIncidents([ev({ createdAt: "pas-une-date" })])
    expect(incidents).toHaveLength(0)
  })

  it("classe les sévérités", () => {
    expect(severityRank("CRITICAL")).toBeGreaterThan(severityRank("HIGH"))
    expect(severityRank("HIGH")).toBeGreaterThan(severityRank("WARNING"))
    expect(severityRank("inconnue")).toBe(0)
  })
})
