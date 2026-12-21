import { describe, it, expect } from "vitest"
import { Home } from "lucide-react"
import {
  ADMIN_HOME_ITEM,
  badgeForNavItem,
  NAVIGATION,
  filterNavItems,
  getAdminNavLocation,
  getMobileNavItems,
  getMenuNavItems,
  getSidebarSections,
  getSuperAdminSections,
  isNavItemActive,
  normalizeAdminTab,
} from "./navigation"

describe("navigation config", () => {
  it("a des items pour chaque espace et device", () => {
    expect(NAVIGATION.dashboard.mobile.length).toBeGreaterThan(0)
    expect(NAVIGATION.dashboard.sidebar.length).toBeGreaterThan(0)
    expect(NAVIGATION.dashboard.menu.length).toBeGreaterThan(0)
    expect(NAVIGATION.admin.mobile.length).toBeGreaterThan(0)
    expect(NAVIGATION.admin.sidebar.length).toBeGreaterThan(0)
    expect(NAVIGATION.admin.menu.length).toBeGreaterThan(0)
  })

  it("filtre les items par rôle", () => {
    const items = [
      { id: "a", href: "/a", label: "A", icon: Home },
      { id: "b", href: "/b", label: "B", icon: Home, requiredRoles: ["ADMIN"] },
    ]
    expect(filterNavItems(items, "USER").length).toBe(1)
    expect(filterNavItems(items, "ADMIN").length).toBe(2)
    expect(filterNavItems(items).length).toBe(1)
  })

  it("retourne les liens mobile dashboard sans admin pour un user standard", () => {
    const items = getMobileNavItems("dashboard", "USER")
    expect(items.some((i) => i.id === "admin")).toBe(false)
    expect(items.some((i) => i.id === "signals")).toBe(true)
  })

  it("expose le lien admin dans le menu pour un admin", () => {
    const items = getMenuNavItems("dashboard", "ADMIN")
    expect(items.some((i) => i.id === "admin")).toBe(true)
  })

  it("retourne 5 contextes admin en mobile (organisation par métier)", () => {
    const items = getMobileNavItems("admin", "ADMIN")
    expect(items.map((i) => i.id)).toEqual(["a-traiter", "membres", "contenus", "pilotage", "securite"])
  })

  it("retourne les sections admin pour la sidebar", () => {
    const sections = getSidebarSections("admin", "ADMIN")
    expect(sections.length).toBe(5)
    expect(sections.map((s) => s.id)).toEqual(["a-traiter", "membres", "contenus", "pilotage", "securite"])
  })

  it("détecte l'active state par pathname", () => {
    const item = { id: "signals", href: "/dashboard/signals", label: "Signaux", icon: Home }
    expect(isNavItemActive(item, "/dashboard/signals", new URLSearchParams())).toBe(true)
    expect(isNavItemActive(item, "/dashboard/journal", new URLSearchParams())).toBe(false)
  })

  it("détecte l'active state par search params pour les tabs admin", () => {
    const item = {
      id: "dashboard",
      href: "/admin?tab=dashboard",
      label: "Tableau de bord",
      icon: Home,
      isActive: (pathname: string, searchParams: URLSearchParams) =>
        pathname === "/admin" && searchParams.get("tab") === "dashboard",
    }
    expect(isNavItemActive(item, "/admin", new URLSearchParams("?tab=dashboard"))).toBe(true)
    expect(isNavItemActive(item, "/admin", new URLSearchParams("?tab=requests"))).toBe(false)
  })

  it("considère /admin sans ?tab comme le tableau de bord (tab par défaut)", () => {
    expect(isNavItemActive(ADMIN_HOME_ITEM, "/admin", new URLSearchParams())).toBe(true)
  })

  it("place le tableau de bord hors des sections métier", () => {
    const sections = getSidebarSections("admin", "ADMIN")
    expect(sections.flatMap((s) => s.items).find((i) => i.id === "dashboard")).toBeUndefined()
    expect(ADMIN_HOME_ITEM.id).toBe("dashboard")
  })

  it("normalise les alias d'onglets admin", () => {
    expect(normalizeAdminTab("users")).toBe("membres")
    expect(normalizeAdminTab(null)).toBe("dashboard")
    expect(normalizeAdminTab("kyc")).toBe("kyc")
  })

  it("retrouve l'entrée de navigation d'un onglet ou d'un chemin", () => {
    expect(getAdminNavLocation("/admin", "kyc")?.item.label).toBe("KYC")
    expect(getAdminNavLocation("/admin", "users")?.item.id).toBe("membres")
    expect(getAdminNavLocation("/admin", null)?.item.id).toBe("dashboard")
    expect(getAdminNavLocation("/admin/messages")?.item.label).toBe("Messagerie")
    expect(getAdminNavLocation("/admin/webhooks/dlq")?.item.id).toBe("dlq")
    expect(getAdminNavLocation("/admin/security/fraud")).toBeNull()
  })

  it("n'ajoute pas d'entrée Système à la barre mobile du SUPER_ADMIN (section injectée à part)", () => {
    const items = getMobileNavItems("admin", "SUPER_ADMIN")
    expect(items.map((i) => i.id)).toEqual(["a-traiter", "membres", "contenus", "pilotage", "securite"])
    expect(items.map((i) => i.id)).not.toContain("systeme")
  })

  it("expose la section Système au SUPER_ADMIN avec ses tabs et ses liens standalone", () => {
    const sections = getSuperAdminSections()
    expect(sections.map((s) => s.id)).toEqual(["systeme"])
    const ids = sections[0].items.map((i) => i.id)
    expect(ids).toEqual(expect.arrayContaining(["settings", "crons", "developer", "cache", "dlq", "queues"]))
  })

  it("masque les outils système aux ADMIN simples", () => {
    const sections = getSidebarSections("admin", "ADMIN")
    const allIds = sections.flatMap((s) => s.items.map((i) => i.id))
    expect(allIds).not.toContain("developer")
    expect(allIds).not.toContain("cache")
    expect(allIds).not.toContain("dlq")
    expect(allIds).not.toContain("queues")
    expect(allIds).not.toContain("settings")
    expect(allIds).not.toContain("crons")
  })

  it("active « À traiter » en mobile sur les onglets requests/kyc/broker/bugs", () => {
    const item = NAVIGATION.admin.mobile.find((i) => i.id === "a-traiter")
    expect(item).toBeDefined()
    for (const tab of ["requests", "kyc", "broker", "bugs"]) {
      expect(isNavItemActive(item!, "/admin", new URLSearchParams(`?tab=${tab}`))).toBe(true)
    }
    // Chemin dédié conservé.
    expect(isNavItemActive(item!, "/admin/a-traiter", new URLSearchParams())).toBe(true)
  })

  it("n'active pas « À traiter » en mobile sur les autres onglets", () => {
    const item = NAVIGATION.admin.mobile.find((i) => i.id === "a-traiter")
    expect(item).toBeDefined()
    expect(isNavItemActive(item!, "/admin", new URLSearchParams("?tab=dashboard"))).toBe(false)
    expect(isNavItemActive(item!, "/admin", new URLSearchParams("?tab=membres"))).toBe(false)
    expect(isNavItemActive(item!, "/admin", new URLSearchParams())).toBe(false)
  })

  it("badgeForNavItem retourne null sans badge", () => {
    expect(badgeForNavItem(undefined, { messages: "9+" })).toBeNull()
  })

  it("badgeForNavItem retourne la valeur formatée pour messages", () => {
    expect(badgeForNavItem("messages", { messages: "9+" })).toBe("9+")
    expect(badgeForNavItem("messages", { messages: null })).toBeNull()
  })

  it("badgeForNavItem retourne null pour une clé inconnue", () => {
    // Clé hors contrat (ancien badge supprimé du type) : aucun badge affiché.
    expect(badgeForNavItem("pendingRequests" as never, { messages: "9+" })).toBeNull()
  })
})
