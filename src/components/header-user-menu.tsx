"use client"

import { useState } from "react"
import Link from "next/link"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@nba/design-system"
import { Bell, BellOff, BellRing, Bug, ChevronDown, LogOut, UserRound } from "lucide-react"
import { useLogout } from "@nba/hooks/use-logout"
import { ReportBugDialog } from "@nba/components/report-bug-dialog"
import { PushAlertsCard } from "@nba/components/push-alerts-card"
import { usePushSubscription } from "@nba/lib/hooks/use-push-subscription"

interface HeaderUserMenuProps {
  id?: string
  name: string
  email?: string
  image?: string | null
  profileHref?: string
}

/**
 * Menu du compte dans l'en-tête (#328) : regroupe profil, état des
 * notifications push, signalement de bug et déconnexion derrière l'avatar,
 * pour ne plus afficher d'icônes ambiguës côte à côte.
 */
export function HeaderUserMenu({ id, name, email, image, profileHref = "/dashboard/profile" }: HeaderUserMenuProps) {
  const [pushOpen, setPushOpen] = useState(false)
  const [bugOpen, setBugOpen] = useState(false)
  const { logout, node: logoutNode } = useLogout({ confirm: false })
  const { state } = usePushSubscription()

  const pushLabel =
    state === "active"
      ? "Notifications push : activées"
      : state === "denied"
        ? "Notifications push : bloquées"
        : state === "unsupported"
          ? "Notifications push : non disponibles"
          : "Notifications push : désactivées"
  const PushIcon = state === "active" ? BellRing : state === "denied" ? BellOff : Bell

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          id={id}
          aria-label="Menu du compte"
          className="flex cursor-pointer items-center gap-2 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground data-popup-open:bg-muted/60"
        >
          <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/20 bg-primary/10">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
            ) : (
              <UserRound className="size-4 text-primary" aria-hidden="true" />
            )}
          </span>
          <span className="hidden text-sm font-medium text-foreground/80 max-w-40 truncate sm:inline">{name}</span>
          <ChevronDown className="size-3.5" aria-hidden="true" />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="flex flex-col gap-0.5 px-2 py-1.5">
            <span className="text-xs font-semibold text-foreground">{name}</span>
            {email ? <span className="truncate text-xs font-normal text-muted-foreground">{email}</span> : null}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem render={<Link href={profileHref} />}>
            <UserRound />
            Profil
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setPushOpen(true)}>
            <PushIcon />
            <span className="flex-1 truncate">{pushLabel}</span>
            <span className="text-xs text-muted-foreground">Gérer</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setBugOpen(true)}>
            <Bug />
            Signaler un bug
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={logout}>
            <LogOut />
            Déconnexion
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={pushOpen} onOpenChange={setPushOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Notifications push</DialogTitle>
            <DialogDescription>
              Active les alertes pour recevoir tes signaux et messages sur cet appareil.
            </DialogDescription>
          </DialogHeader>
          <PushAlertsCard variant="full" />
        </DialogContent>
      </Dialog>

      <ReportBugDialog open={bugOpen} onOpenChange={setBugOpen} hideTrigger />
      {logoutNode}
    </>
  )
}
