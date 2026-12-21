"use client"

import { useState } from "react"
import { BrandLogo } from "@nba/app/components/brand-logo"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { Dialog, DialogContent, DialogHeader, DialogTitle, Button, cn } from "@nba/design-system"
import { PushAlertsCard } from "@nba/components/push-alerts-card"
import { useLogout } from "@nba/hooks/use-logout"
import { ReportBugDialog } from "@nba/components/report-bug-dialog"
import {
  ADMIN_HOME_ITEM,
  getMenuNavItems,
  getSidebarSections,
  getSuperAdminSections,
  isNavItemActive,
  type NavItem,
  type NavSpace,
  type UserRole,
} from "@nba/config/navigation"
import {
  LayoutDashboard,
  LogOut,
  Menu,
  Shield,
  X,
} from "lucide-react"

interface MobileMenuProps {
  space: NavSpace
  user: {
    id: string
    name: string
    email: string
    image?: string | null
    role?: UserRole
  }
}

export function MobileMenu({ space, user }: MobileMenuProps) {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { logout, node: logoutNode } = useLogout()

  const links = getMenuNavItems(space, user.role)
  const showAdminSwitch = space === "dashboard" && (user.role === "ADMIN" || user.role === "SUPER_ADMIN")

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        className="md:hidden size-10 rounded-md"
        aria-label="Menu"
      >
        <Menu className="size-5" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          className="left-0 top-0 bottom-0 right-auto translate-x-0 translate-y-0 rounded-none h-full w-[280px] max-w-[85vw] p-0 gap-0 data-[state=open]:slide-in-from-left data-[state=closed]:slide-out-to-left"
          showCloseButton={false}
        >
          <DialogHeader className="flex flex-row items-center justify-between space-y-0 p-4 border-b border-border">
            <DialogTitle className="flex items-center gap-2.5 font-bold text-base">
              <BrandLogo />
            </DialogTitle>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setOpen(false)}
              className="rounded-full size-8"
              aria-label="Fermer le menu"
            >
              <X className="size-4" />
            </Button>
          </DialogHeader>

          <nav aria-label="Navigation principale" className="flex-1 overflow-y-auto p-3 space-y-1" tabIndex={0}>
            {space === "admin" ? (
              (() => {
                const sections = [
                  { label: "", items: [ADMIN_HOME_ITEM] },
                  ...getSidebarSections("admin", user.role).map((s) => ({ label: s.label, items: s.items })),
                  ...(user.role === "SUPER_ADMIN"
                    ? getSuperAdminSections().map((s) => ({ label: s.label, items: s.items as NavItem[] }))
                    : []),
                ]
                return sections.flatMap((section, si) => {
                  const sectionLinks = section.items
                  if (sectionLinks.length === 0) return []
                  return [
                    si > 0 ? <div key={`sep-${si}`} className="h-3" /> : null,
                    section.label ? (
                      <p key={`h-${si}`} className="px-3 pt-1 pb-1 text-xs font-bold text-muted-foreground uppercase tracking-wider">
                        {section.label}
                      </p>
                    ) : null,
                    ...sectionLinks.map((link) => {
                      const Icon = link.icon
                      const isActive = isNavItemActive(link, pathname, searchParams)
                      return (
                        <Link
                          key={link.id}
                          href={link.href}
                          onClick={() => setOpen(false)}
                          aria-current={isActive ? "page" : undefined}
                          className={cn(
                            "flex items-center gap-3 px-3 py-3 text-sm font-medium rounded-md transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                            isActive
                              ? "bg-primary text-primary-foreground"
                              : "text-muted-foreground hover:text-foreground hover:bg-muted"
                          )}
                        >
                          <Icon className="size-5 shrink-0" />
                          <span>{link.label}</span>
                        </Link>
                      )
                    }),
                  ]
                })
              })()
            ) : (
              links.map((link) => {
                const Icon = link.icon
                const isActive = isNavItemActive(link, pathname, searchParams)
                return (
                  <Link
                    key={link.id}
                    href={link.href}
                    onClick={() => setOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 px-3 py-3 text-sm font-medium rounded-md transition-colors min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                    )}
                  >
                    <Icon className="size-5 shrink-0" />
                    <span>{link.label}</span>
                  </Link>
                )
              })
            )}

            {showAdminSwitch && (
              <Link
                href="/admin"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 px-3 py-3 text-sm font-medium rounded-md transition-colors border border-dashed border-border text-muted-foreground hover:text-primary hover:border-primary/50 hover:bg-primary/5 mt-3 min-h-[44px]"
              >
                <Shield className="size-5 shrink-0" />
                <span>Accéder à l&apos;Admin</span>
              </Link>
            )}

            {space === "admin" && (
              <Link
                href="/dashboard"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 px-3 py-3 text-sm font-medium rounded-md transition-colors border border-dashed border-border text-muted-foreground hover:text-primary hover:border-primary/50 hover:bg-primary/5 mt-3 min-h-[44px]"
              >
                <LayoutDashboard className="size-5 shrink-0" />
                <span>Retour au Dashboard</span>
              </Link>
            )}

            <div className="mt-3">
              <ReportBugDialog
                variant="ghost"
                label="Signaler un bug"
                className="w-full justify-start px-3 py-3 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted min-h-[44px]"
                onOpenChange={(open) => { if (open) setOpen(false) }}
              />
            </div>
          </nav>

          <div className="border-t border-border p-3">
            <div className="flex items-center gap-3 px-3 py-2 mb-2">
              <div className="flex items-center justify-center size-9 rounded-full bg-primary/10 border border-primary/20 shrink-0">
                <span className="text-xs font-bold text-primary">{user.name?.charAt(0)?.toUpperCase() || "U"}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold truncate text-foreground">{user.name}</p>
                <p className="text-xs truncate text-muted-foreground">{user.email}</p>
              </div>
              <PushAlertsCard variant="compact" />
            </div>
            <Button
              variant="ghost"
              onClick={logout}
              className="w-full justify-start gap-3 px-3 py-3 text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-md min-h-[44px]"
            >
              <LogOut className="size-4" />
              <span>Déconnexion</span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {logoutNode}
    </>
  )
}
