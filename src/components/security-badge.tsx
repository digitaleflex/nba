"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { ShieldAlert, ShieldCheck } from "lucide-react"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger, cn } from "@nba/design-system"

interface Summary {
  riskScore: number
  riskLevel: string
  activeSessions: number
  suspiciousEvents24h: number
  lastCheckAt: string | null
}

function timeAgo(iso: string | null): string {
  if (!iso) return "à l'instant"
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000))
  if (minutes < 1) return "à l'instant"
  if (minutes < 60) return `il y a ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `il y a ${hours} h`
  return `il y a ${Math.floor(hours / 24)} j`
}

/**
 * Badge « compte protégé » du header (#292) : rend la surveillance visible
 * et mène à la page Sécurité. Rouge/ambre si des signaux à risque existent.
 */
export function SecurityBadge() {
  const [summary, setSummary] = useState<Summary | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const res = await fetch("/api/dashboard/security/summary")
        if (!res.ok) return
        const data = (await res.json()) as Summary
        if (!cancelled) setSummary(data)
      } catch {
        /* indicateur discret : on ignore les erreurs réseau */
      }
    }
    load()
    const id = setInterval(load, 5 * 60_000)
    return () => { cancelled = true; clearInterval(id) }
  }, [])

  const alert = (summary?.suspiciousEvents24h ?? 0) > 0 || (summary?.riskScore ?? 0) >= 40
  const Icon = alert ? ShieldAlert : ShieldCheck

  const tooltip = summary
    ? `${alert ? "Activité à surveiller" : "Votre compte est surveillé 24/7"}. Risque ${summary.riskLevel} · Dernière vérification : ${timeAgo(summary.lastCheckAt)}`
    : "Sécurité de mon compte"

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger
          render={
            <Link
              href="/dashboard/security"
              aria-label={`Sécurité du compte : ${tooltip}`}
              className={cn(
                "p-2 rounded-lg transition-colors hover:bg-muted/50",
                alert ? "text-amber-600" : "text-success",
              )}
            >
              <Icon className="size-4" aria-hidden="true" />
            </Link>
          }
        />
        <TooltipContent>{tooltip}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
