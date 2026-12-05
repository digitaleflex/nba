"use client"

import { useEffect, useState } from "react"
import { Button, cn } from "@nba/design-system"
import type { ConnectionStatus as SocketStatus } from "@nba/lib/hooks/use-socket"

interface ConnectionStatusProps {
  status: SocketStatus
  onRefresh: () => void
  /** Délai avant de basculer en « hors ligne » (8 s par défaut). */
  delayMs?: number
}

/**
 * Pastille de connexion temps réel (#417).
 * - connected → « En direct »
 * - < delayMs sans connexion → « Connexion… »
 * - ≥ delayMs sans connexion → « Hors ligne — actualise la page » + bouton Actualiser.
 * Tutoiement (voir #415).
 */
export function ConnectionStatus({ status, onRefresh, delayMs = 8000 }: ConnectionStatusProps) {
  const [offline, setOffline] = useState(false)

  useEffect(() => {
    // Bascule différée hors ligne : les setState ci-dessous sont voulus (#417).
    if (status === "connected") {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOffline(false)
      return
    }
    const id = setTimeout(() => {
      setOffline(true)
    }, delayMs)
    return () => clearTimeout(id)
  }, [status, delayMs])

  if (status === "connected") {
    return (
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <span className={cn("inline-block h-2 w-2 rounded-full bg-emerald-400 animate-pulse")} />
        En direct
      </span>
    )
  }

  if (!offline) {
    return (
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <span className={cn("inline-block h-2 w-2 rounded-full bg-neutral-500")} />
        Connexion…
      </span>
    )
  }

  return (
    <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <span className={cn("inline-block h-2 w-2 rounded-full bg-neutral-500")} />
      Hors ligne — actualise la page
      <Button variant="outline" size="sm" onClick={onRefresh} className="ml-1">
        Actualiser
      </Button>
    </span>
  )
}
