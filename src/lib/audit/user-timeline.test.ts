import { describe, expect, it } from "vitest"
import type { AuditEvent } from "./types"
import {
  DEFAULT_SESSION_IDLE_MS,
  formatDuration,
  groupIntoSessions,
  parseUserAgent,
  toAscendingEvents,
} from "./user-timeline"

let seq = 0

function event(createdAt: string, overrides: Partial<AuditEvent> = {}): AuditEvent {
  seq += 1
  return {
    id: `evt-${String(seq).padStart(3, "0")}`,
    userId: "user-1",
    action: "signal.created",
    resourceType: "signal",
    resourceId: null,
    resourceLabel: null,
    details: null,
    ipAddress: "203.0.113.10",
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36",
    createdAt,
    severity: "info",
    user: { name: "Test", email: "test@example.com" },
    ...overrides,
  }
}

describe("toAscendingEvents", () => {
  it("trie du plus ancien au plus récent", () => {
    const sorted = toAscendingEvents([
      event("2026-12-20T12:00:00Z"),
      event("2026-12-20T08:00:00Z"),
      event("2026-12-20T10:00:00Z"),
    ])
    expect(sorted.map((e) => e.createdAt)).toEqual([
      "2026-12-20T08:00:00Z",
      "2026-12-20T10:00:00Z",
      "2026-12-20T12:00:00Z",
    ])
  })
})

describe("groupIntoSessions", () => {
  it("regroupe connexion → activité → déconnexion en une session et calcule la durée", () => {
    const sessions = groupIntoSessions([
      event("2026-12-20T10:00:00Z", { action: "LOGIN_SUCCESS", resourceType: "session" }),
      event("2026-12-20T10:10:00Z"),
      event("2026-12-20T10:20:00Z", { action: "session.logout", resourceType: "session" }),
    ])

    expect(sessions).toHaveLength(1)
    expect(sessions[0].events).toHaveLength(3)
    expect(sessions[0].durationMs).toBe(20 * 60 * 1000)
    expect(sessions[0].hasLogin).toBe(true)
    expect(sessions[0].endedByLogout).toBe(true)
    expect(sessions[0].ipAddresses).toEqual(["203.0.113.10"])
  })

  it("coupe une session après une inactivité supérieure au seuil", () => {
    const sessions = groupIntoSessions([
      event("2026-12-20T10:00:00Z"),
      event("2026-12-20T10:10:00Z"),
      event("2026-12-20T12:00:00Z"),
    ])

    expect(sessions).toHaveLength(2)
    expect(sessions[0].events).toHaveLength(2)
    expect(sessions[1].events).toHaveLength(1)
    expect(sessions[1].durationMs).toBe(0)
  })

  it("respecte un seuil d'inactivité personnalisé", () => {
    const events = [
      event("2026-12-20T10:00:00Z"),
      event("2026-12-20T10:05:00Z"),
    ]
    expect(groupIntoSessions(events)).toHaveLength(1)
    expect(groupIntoSessions(events, { idleMs: 60_000 })).toHaveLength(2)
  })

  it("ouvre une nouvelle session à chaque connexion", () => {
    const sessions = groupIntoSessions([
      event("2026-12-20T10:00:00Z", { action: "session.login" }),
      event("2026-12-20T10:05:00Z"),
      event("2026-12-20T10:10:00Z", { action: "session.login" }),
      event("2026-12-20T10:12:00Z"),
    ])

    expect(sessions).toHaveLength(2)
    expect(sessions[0].events).toHaveLength(2)
    expect(sessions[1].events).toHaveLength(2)
    expect(sessions[1].durationMs).toBe(2 * 60 * 1000)
  })

  it("signale un échec de connexion sans le confondre avec une connexion", () => {
    const [session] = groupIntoSessions([
      event("2026-12-20T10:00:00Z", { action: "LOGIN_FAILED", severity: "warning" }),
    ])
    expect(session.hasFailedLogin).toBe(true)
    expect(session.hasLogin).toBe(false)
  })

  it("retourne les sessions dans l'ordre chronologique même si l'entrée est descendante", () => {
    const sessions = groupIntoSessions([
      event("2026-12-20T14:00:00Z"),
      event("2026-12-20T12:00:00Z"),
      event("2026-12-20T10:00:00Z"),
    ])
    expect(sessions.map((s) => s.startedAt)).toEqual([
      "2026-12-20T10:00:00Z",
      "2026-12-20T12:00:00Z",
      "2026-12-20T14:00:00Z",
    ])
  })

  it("regroupe par défaut sur 30 minutes d'inactivité", () => {
    expect(DEFAULT_SESSION_IDLE_MS).toBe(30 * 60 * 1000)
  })
})

describe("parseUserAgent", () => {
  it("détecte Chrome sur Windows", () => {
    expect(
      parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36"),
    ).toEqual({ browser: "Chrome", os: "Windows", device: "Ordinateur" })
  })

  it("détecte Safari sur iPhone", () => {
    expect(
      parseUserAgent(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1",
      ),
    ).toEqual({ browser: "Safari", os: "iOS", device: "Mobile" })
  })

  it("détecte Firefox sur Linux", () => {
    expect(parseUserAgent("Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0")).toEqual({
      browser: "Firefox",
      os: "Linux",
      device: "Ordinateur",
    })
  })

  it("retourne des champs nuls sans User-Agent", () => {
    expect(parseUserAgent(null)).toEqual({ browser: null, os: null, device: null })
  })
})

describe("formatDuration", () => {
  it("formate les durées courtes et longues", () => {
    expect(formatDuration(0)).toBe("0 s")
    expect(formatDuration(45_000)).toBe("45 s")
    expect(formatDuration(3 * 60_000)).toBe("3 min")
    expect(formatDuration((2 * 60 + 15) * 60_000)).toBe("2 h 15")
    expect(formatDuration(2 * 60 * 60_000)).toBe("2 h")
  })
})
