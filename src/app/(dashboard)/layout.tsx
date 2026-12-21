import { redirect } from "next/navigation"
import { BrandLogo } from "@nba/app/components/brand-logo"
import { getServerSession } from "@nba/lib/get-session"
import { prisma } from "@nba/lib/db"
import Link from "next/link"
import { User, Bell } from "lucide-react"
import { AppShell } from "@nba/app/components/app-shell"
import { MobileMenu } from "@nba/app/components/mobile-menu"
import { NotificationBell } from "@nba/components/notification-bell"
import { SecurityBadge } from "@nba/components/security-badge"
import { MessageBadge } from "@nba/components/message-badge"
import { HeaderUserMenu } from "@nba/components/header-user-menu"
import { WelcomeGuide } from "./dashboard/welcome-guide"
import { CoachIA } from "@nba/components/coach-ia"
import { PageBreadcrumbs } from "@nba/app/components/breadcrumbs"

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession()
  if (!session?.user) redirect("/login")

  let role: string | undefined
  try {
    const userDb = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: { select: { name: true } } },
    })
    role = userDb?.role?.name
  } catch {
    // Non-critical — fallback to undefined
  }

  const user = {
    ...session.user,
    role,
  }

  const desktopHeader = (
    <header className="hidden md:flex items-center justify-between border-b bg-card/50 backdrop-blur-xl sticky top-0 z-40 px-6 py-2.5">
      <div className="flex-1" />
      <div className="flex items-center gap-1">
        <MessageBadge />
        <NotificationBell />
        <SecurityBadge />
        <HeaderUserMenu id="profile-nav" name={user.name} email={user.email} image={user.image} />
      </div>
    </header>
  )

  const mobileHeader = (
    <header className="md:hidden border-b bg-card/80 backdrop-blur-xl sticky top-0 z-40 px-4 py-3 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <MobileMenu space="dashboard" user={user} />
        <BrandLogo className="[&_.font-display]:text-base" />
      </div>
      <div className="flex items-center gap-2">
        <SecurityBadge />
        <Link
          href="/dashboard/notifications"
          className="relative p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-neutral-100 dark:hover:bg-neutral-900 transition-colors"
          title="Notifications"
          aria-label="Notifications"
        >
          <Bell className="size-4" aria-hidden="true" />
        </Link>
        <Link id="profile-nav-mobile" href="/dashboard/profile" title="Modifier mon profil" aria-label="Modifier mon profil">
          <div className="size-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
            <User className="size-4 text-primary" aria-hidden="true" />
          </div>
        </Link>
      </div>
    </header>
  )

  return (
    <AppShell space="dashboard" user={user} desktopHeader={desktopHeader} desktopSubheader={<PageBreadcrumbs />} mobileHeader={mobileHeader}>
      <WelcomeGuide />
      <CoachIA />
      {children}
    </AppShell>
  )
}
