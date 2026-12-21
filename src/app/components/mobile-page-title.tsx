"use client"

import { usePathname, useSearchParams } from "next/navigation"
import { getAdminNavLocation } from "@nba/config/navigation"

export function MobilePageTitle() {
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const location = getAdminNavLocation(pathname, searchParams.get("tab"))
  if (!location) return null

  return <span className="font-semibold text-sm text-foreground truncate">{location.item.label}</span>
}
