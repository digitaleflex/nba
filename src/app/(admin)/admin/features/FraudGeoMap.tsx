"use client"

import "leaflet/dist/leaflet.css"
import { useCallback, useEffect, useRef, useState } from "react"
import type { LayerGroup, Map as LeafletMap } from "leaflet"
import { Card, CardContent, Badge, Button, EmptyState, cn } from "@nba/design-system"
import { Globe, Loader2, RefreshCw } from "lucide-react"
import { fmtDateTime, severityStyle } from "./fraud-shared"

interface GeoEvent {
  id: string
  type: string
  severity: string
  createdAt: string
  ipAddress: string | null
  city: string | null
  country: string | null
  userEmail: string | null
}

interface Zone {
  key: string
  lat: number
  lon: number
  count: number
  maxSeverity: string
  types: string[]
  userCount: number
  cities: string[]
  countries: string[]
  lastAt: string
  events: GeoEvent[]
}

interface GeoResponse {
  zones: Zone[]
  eventCount: number
  truncated: boolean
  hours: number
  types: string[]
}

// Couleurs hexadécimales : Leaflet les applique en attributs SVG, les
// variables CSS du design-system ne s'y résolvent pas.
const MARKER_COLOR: Record<string, string> = {
  INFO: "#076c42",
  WARNING: "#f59e0b",
  HIGH: "#f97316",
  CRITICAL: "#b3312e",
}

export function FraudGeoMap() {
  const [data, setData] = useState<GeoResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [severity, setSeverity] = useState("")
  const [type, setType] = useState("")
  const [hours, setHours] = useState(24 * 7)

  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<LeafletMap | null>(null)
  const layersRef = useRef<LayerGroup | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams({ hours: String(hours) })
      if (severity) p.set("severity", severity)
      if (type) p.set("type", type)
      const res = await fetch(`/api/admin/security/fraud/geo?${p}`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setData(await res.json())
      setError(null)
    } catch {
      setError("Erreur de chargement des données géographiques. Réessaie.")
    } finally {
      setLoading(false)
    }
  }, [hours, severity, type])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { refresh() }, [refresh])

  // Initialise la carte une fois, puis redessine les marqueurs à chaque donnée.
  useEffect(() => {
    if (!data || !containerRef.current) return
    let cancelled = false
    ;(async () => {
      const L = (await import("leaflet")).default
      if (cancelled || !containerRef.current) return
      if (!mapRef.current) {
        const map = L.map(containerRef.current, { scrollWheelZoom: false, worldCopyJump: true }).setView([20, 0], 2)
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 18,
        }).addTo(map)
        mapRef.current = map
        layersRef.current = L.layerGroup().addTo(map)
      }
      const layers = layersRef.current
      if (!layers) return
      layers.clearLayers()
      for (const zone of data.zones) {
        const color = MARKER_COLOR[zone.maxSeverity] ?? MARKER_COLOR.INFO
        const marker = L.circleMarker([zone.lat, zone.lon], {
          radius: Math.min(26, 6 + Math.log2(zone.count + 1) * 4),
          color,
          fillColor: color,
          fillOpacity: 0.5,
          weight: 1.5,
        })
        const popup = document.createElement("div")
        popup.className = "space-y-1 text-xs"
        const title = document.createElement("p")
        title.className = "font-semibold"
        title.textContent = `${[...zone.cities, ...zone.countries].join(", ") || zone.key} — ${zone.count} événement${zone.count > 1 ? "s" : ""}`
        popup.appendChild(title)
        for (const e of zone.events.slice(0, 8)) {
          const line = document.createElement("p")
          line.className = "text-neutral-600"
          line.textContent = `${new Date(e.createdAt).toLocaleString("fr-FR")} · ${e.type} · ${e.severity}${e.ipAddress ? ` · ${e.ipAddress}` : ""}`
          popup.appendChild(line)
        }
        marker.bindPopup(popup, { maxWidth: 300 })
        marker.addTo(layers)
      }
    })()
    return () => { cancelled = true }
  }, [data])

  useEffect(() => () => { mapRef.current?.remove(); mapRef.current = null; layersRef.current = null }, [])

  const zones = data?.zones ?? []

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-wrap items-end gap-2">
            <div className="space-y-1">
              <label htmlFor="geo-severity" className="text-xs font-medium text-muted-foreground">Sévérité</label>
              <select id="geo-severity" className="px-3 py-2 text-sm rounded-lg border bg-background" value={severity} onChange={(e) => setSeverity(e.target.value)}>
                <option value="">Toutes</option>
                {["CRITICAL", "HIGH", "WARNING", "INFO"].map((s) => <option key={s} value={s}>{severityStyle(s).label}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="geo-type" className="text-xs font-medium text-muted-foreground">Type</label>
              <select id="geo-type" className="px-3 py-2 text-sm rounded-lg border bg-background max-w-[220px]" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">Tous</option>
                {(data?.types ?? []).map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="geo-hours" className="text-xs font-medium text-muted-foreground">Période</label>
              <select id="geo-hours" className="px-3 py-2 text-sm rounded-lg border bg-background" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                <option value={24}>24 h</option>
                <option value={24 * 7}>7 jours</option>
                <option value={24 * 30}>30 jours</option>
              </select>
            </div>
            <Button size="sm" variant="outline" onClick={refresh} disabled={loading} className="ml-auto">
              {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
              <span className="ml-1">Actualiser</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {loading && !data ? (
        <div className="flex justify-center py-20"><Loader2 className="size-6 animate-spin text-primary" /></div>
      ) : zones.length === 0 ? (
        <EmptyState icon={Globe} title="Aucune donnée géographique" description="Aucun événement de sécurité géolocalisé sur la période. Les événements sans latitude/longitude ne peuvent pas être placés sur la carte." />
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {zones.length} zone{zones.length > 1 ? "s" : ""} · {data?.eventCount ?? 0} événement{(data?.eventCount ?? 0) > 1 ? "s" : ""} géolocalisé{(data?.eventCount ?? 0) > 1 ? "s" : ""}
            {data?.truncated ? " · limité aux 2000 événements les plus récents" : ""} · regroupement par ~11 km
          </p>

          <Card className="overflow-hidden">
            <div ref={containerRef} className="h-[420px] w-full" aria-hidden="true" />
          </Card>

          <Card>
            <CardContent className="p-4 sm:p-6 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Zones suspectes (équivalent accessible de la carte)</h3>
              <div className="space-y-2 max-h-[420px] overflow-y-auto" role="region" aria-label="Zones suspectes" tabIndex={0}>
                {zones.map((zone) => {
                  const style = severityStyle(zone.maxSeverity)
                  return (
                    <div key={zone.key} className="rounded-lg border border-border/60 p-3 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-medium flex items-center gap-1.5">
                          <span className={cn("size-2 rounded-full", style.dot)} aria-hidden="true" />
                          {[...zone.cities, ...zone.countries].join(", ") || zone.key}
                        </p>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className={cn("text-xs", style.badge)}>{style.label}</Badge>
                          <Badge variant="outline" className="text-xs">{zone.count} événement{zone.count > 1 ? "s" : ""}</Badge>
                          <Badge variant="outline" className="text-xs">{zone.userCount} utilisateur{zone.userCount > 1 ? "s" : ""}</Badge>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">Dernier : {fmtDateTime(zone.lastAt)} · {zone.types.join(", ")}</p>
                      <ul className="text-xs text-muted-foreground space-y-0.5">
                        {zone.events.slice(0, 5).map((e) => (
                          <li key={e.id} className="truncate">
                            {fmtDateTime(e.createdAt)} · {e.type} · {e.severity}{e.ipAddress ? ` · ${e.ipAddress}` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
