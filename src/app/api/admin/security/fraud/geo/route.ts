import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@nba/lib/db"
import { requireRole, handleAuthError } from "@nba/lib/auth-utils"
import { rateLimitMiddleware } from "@nba/lib/rate-limit"
import { CATALOG } from "@nba/lib/security/security-event-catalog"
import type { Prisma, SecurityEventType, SecuritySeverity } from "@nba/generated/prisma/client"

const rl = rateLimitMiddleware({ window: 10, max: 30 })
const SEVERITIES: SecuritySeverity[] = ["INFO", "WARNING", "HIGH", "CRITICAL"]
const SEVERITY_RANK: Record<string, number> = { INFO: 0, WARNING: 1, HIGH: 2, CRITICAL: 3 }
const MAX_EVENTS = 2000
const MAX_EVENTS_PER_ZONE = 15

type GeoEvent = {
  id: string
  type: string
  severity: string
  createdAt: string
  ipAddress: string | null
  city: string | null
  country: string | null
  userEmail: string | null
}

type Zone = {
  key: string
  lat: number
  lon: number
  count: number
  maxSeverity: string
  types: Set<string>
  users: Set<string>
  cities: Set<string>
  countries: Set<string>
  lastAt: string
  events: GeoEvent[]
}

export async function GET(req: NextRequest) {
  try {
    await requireRole(["ADMIN", "SUPER_ADMIN"])
    const rlRes = await rl(req, "fraud:geo")
    if (rlRes) return rlRes

    const sp = req.nextUrl.searchParams
    const severity = (sp.get("severity") ?? "")
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter((s): s is SecuritySeverity => SEVERITIES.includes(s as SecuritySeverity))
    const typeParam = sp.get("type")?.trim()
    const type = typeParam && typeParam in CATALOG ? (typeParam as SecurityEventType) : undefined
    const hours = Math.min(24 * 30, Math.max(1, Number(sp.get("hours")) || 24 * 7))

    const where: Prisma.SecurityEventWhereInput = {
      createdAt: { gte: new Date(Date.now() - hours * 3600 * 1000) },
      latitude: { not: null },
      longitude: { not: null },
    }
    if (severity.length > 0) where.severity = { in: severity }
    if (type) where.type = type

    const rows = await prisma.securityEvent.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: MAX_EVENTS,
      select: {
        id: true,
        type: true,
        severity: true,
        latitude: true,
        longitude: true,
        city: true,
        country: true,
        ipAddress: true,
        userId: true,
        createdAt: true,
        user: { select: { email: true } },
      },
    })

    const zones = new Map<string, Zone>()
    for (const e of rows) {
      if (e.latitude == null || e.longitude == null) continue
      // Arrondi à ~11 km : regroupe une même ville/zone sans tout confondre.
      const lat = Math.round(e.latitude * 10) / 10
      const lon = Math.round(e.longitude * 10) / 10
      const key = `${lat},${lon}`
      let zone = zones.get(key)
      if (!zone) {
        zone = {
          key,
          lat,
          lon,
          count: 0,
          maxSeverity: "INFO",
          types: new Set(),
          users: new Set(),
          cities: new Set(),
          countries: new Set(),
          lastAt: e.createdAt.toISOString(),
          events: [],
        }
        zones.set(key, zone)
      }
      zone.count += 1
      if ((SEVERITY_RANK[e.severity] ?? 0) > (SEVERITY_RANK[zone.maxSeverity] ?? 0)) zone.maxSeverity = e.severity
      zone.types.add(e.type)
      zone.users.add(e.userId)
      if (e.city) zone.cities.add(e.city)
      if (e.country) zone.countries.add(e.country)
      if (e.createdAt.toISOString() > zone.lastAt) zone.lastAt = e.createdAt.toISOString()
      if (zone.events.length < MAX_EVENTS_PER_ZONE) {
        zone.events.push({
          id: e.id,
          type: e.type,
          severity: e.severity,
          createdAt: e.createdAt.toISOString(),
          ipAddress: e.ipAddress,
          city: e.city,
          country: e.country,
          userEmail: e.user?.email ?? null,
        })
      }
    }

    const payload = [...zones.values()]
      .sort((a, b) => b.count - a.count)
      .map((z) => ({
        key: z.key,
        lat: z.lat,
        lon: z.lon,
        count: z.count,
        maxSeverity: z.maxSeverity,
        types: [...z.types],
        userCount: z.users.size,
        cities: [...z.cities],
        countries: [...z.countries],
        lastAt: z.lastAt,
        events: z.events,
      }))

    return NextResponse.json({
      zones: payload,
      eventCount: rows.length,
      truncated: rows.length === MAX_EVENTS,
      hours,
      types: [...new Set(rows.map((e) => e.type))].sort(),
    })
  } catch (error) {
    return handleAuthError(error)
  }
}
