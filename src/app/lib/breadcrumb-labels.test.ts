import { describe, it, expect } from "vitest"
import { ADMIN_CONTEXTS } from "@nba/app/(admin)/admin/admin-context"
import { pathToSegments } from "./breadcrumb-labels"

function lastLabel(pathname: string, tab?: string | null): string | undefined {
  const segments = pathToSegments(pathname, tab)
  return segments[segments.length - 1]?.label
}

describe("pathToSegments (admin)", () => {
  it("racine admin : tableau de bord par défaut", () => {
    expect(pathToSegments("/admin").map((s) => s.label)).toEqual(["Console Admin", "Tableau de bord"])
  })

  it("chaque onglet admin a un fil d'Ariane", () => {
    const tabs = ADMIN_CONTEXTS.flatMap((c) => c.tabs.map((t) => t.value))
    for (const tab of tabs) {
      const segments = pathToSegments("/admin", tab)
      expect(segments[0]?.label, tab).toBe("Console Admin")
      expect(segments.length, tab).toBeGreaterThanOrEqual(2)
    }
  })

  it("l'alias users pointe vers Membres", () => {
    expect(lastLabel("/admin", "users")).toBe("Membres")
  })

  it("les pages admin hors onglets ont un fil d'Ariane", () => {
    const paths = [
      "/admin/a-traiter",
      "/admin/audit",
      "/admin/bulk-message",
      "/admin/cache",
      "/admin/coaching",
      "/admin/developer",
      "/admin/messages",
      "/admin/queues",
      "/admin/redpills",
      "/admin/security/fraud",
      "/admin/support",
      "/admin/tracker",
      "/admin/webhooks/dlq",
    ]
    for (const path of paths) {
      const segments = pathToSegments(path)
      expect(segments[0]?.label, path).toBe("Console Admin")
      expect(segments.length, path).toBeGreaterThanOrEqual(2)
    }
  })

  it("détaille les pages enfants sans entrée de navigation", () => {
    expect(pathToSegments("/admin/security/fraud").map((s) => s.label)).toEqual([
      "Console Admin",
      "Sécurité",
      "Anti-fraude",
    ])
  })
})

describe("pathToSegments (dashboard)", () => {
  it("conserve les mappings existants", () => {
    expect(pathToSegments("/dashboard").map((s) => s.label)).toEqual(["Tableau de bord"])
    expect(pathToSegments("/dashboard/signals").map((s) => s.label)).toEqual([
      "Tableau de bord",
      "Signaux",
    ])
  })

  it("retourne un tableau vide pour un chemin inconnu", () => {
    expect(pathToSegments("/inconnu")).toEqual([])
  })
})
