import dns from "node:dns/promises"
import http from "node:http"
import https from "node:https"
import { isIP, type LookupFunction } from "node:net"
import { getCached } from "@nba/lib/cache"
import { logger } from "@nba/lib/logger"
import {
  isPrivateIp,
  parseHttpUrl,
  parseLinkPreview,
  type LinkPreview,
} from "../link-preview"

const log = logger.child({ module: "link-preview" })

const MAX_BYTES = 512 * 1024
const TIMEOUT_MS = 5000
const MAX_REDIRECTS = 3
const CACHE_TTL_SECONDS = 3600

const USER_AGENT = "NBA-LinkPreview/1.0 (+https://github.com/digitaleflex/nba)"
const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata.google.internal",
])

/** URL refusée par la garde SSRF (schéma, port, IP privée, redirection…). */
export class UnsafeUrlError extends Error {
  constructor(message = "URL non autorisée") {
    super(message)
    this.name = "UnsafeUrlError"
  }
}

function stripBrackets(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, "")
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase()
  return (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".localhost") ||
    host.endsWith(".local")
  )
}

/**
 * Résout l'hôte et refuse l'URL si une seule adresse résolue est privée.
 * Retourne l'adresse à épingler pour la connexion (anti DNS-rebinding).
 */
async function resolvePublicAddress(url: URL): Promise<{ address: string; family: 4 | 6 }> {
  const hostname = stripBrackets(url.hostname)
  if (isBlockedHostname(hostname)) throw new UnsafeUrlError()

  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new UnsafeUrlError()
    return { address: hostname, family: hostname.includes(":") ? 6 : 4 }
  }

  let results: { address: string; family: number }[]
  try {
    results = await dns.lookup(hostname, { all: true, verbatim: true })
  } catch {
    throw new UnsafeUrlError("DNS introuvable")
  }
  if (results.length === 0) throw new UnsafeUrlError("DNS introuvable")
  for (const result of results) {
    if (isPrivateIp(result.address)) throw new UnsafeUrlError()
  }
  const first = results[0]
  return { address: first.address, family: first.family === 6 ? 6 : 4 }
}

/** Lookup épinglé : la connexion ne peut pas être redirigée vers une autre IP. */
function pinnedLookup(address: string, family: 4 | 6): LookupFunction {
  return (_hostname, options, callback) => {
    if (options && "all" in options && options.all) {
      callback(null, [{ address, family }], family)
    } else {
      callback(null, address, family)
    }
  }
}

interface RawResponse {
  status: number
  location: string | null
  contentType: string
  body: string
}

function requestOnce(url: URL, address: string, family: 4 | 6): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const isHttps = url.protocol === "https:"
    const hostname = stripBrackets(url.hostname)
    const options: https.RequestOptions = {
      protocol: url.protocol,
      hostname,
      port: url.port || (isHttps ? 443 : 80),
      path: `${url.pathname}${url.search}`,
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        "Accept-Language": "fr,fr-FR;q=0.9,en;q=0.8",
      },
      lookup: pinnedLookup(address, family),
      timeout: TIMEOUT_MS,
      ...(isHttps && !isIP(hostname) ? { servername: hostname } : {}),
    }

    const req = (isHttps ? https : http).request(options, (res) => {
      const status = res.statusCode ?? 0
      const locationHeader = res.headers.location
      const location = Array.isArray(locationHeader)
        ? locationHeader[0] ?? null
        : locationHeader ?? null
      const contentType = String(res.headers["content-type"] ?? "")

      if (status >= 300 && status < 400) {
        res.resume()
        resolve({ status, location, contentType, body: "" })
        return
      }
      if (status < 200 || status >= 300) {
        res.resume()
        resolve({ status, location: null, contentType, body: "" })
        return
      }
      if (!/text\/html|application\/xhtml/i.test(contentType)) {
        res.resume()
        resolve({ status, location: null, contentType, body: "" })
        return
      }

      const chunks: Buffer[] = []
      let size = 0
      let settled = false
      res.on("data", (chunk: Buffer) => {
        if (settled) return
        size += chunk.length
        if (size > MAX_BYTES) {
          chunks.push(chunk.subarray(0, chunk.length - (size - MAX_BYTES)))
          settled = true
          res.destroy()
          resolve({
            status,
            location: null,
            contentType,
            body: Buffer.concat(chunks).toString("utf8"),
          })
          return
        }
        chunks.push(chunk)
      })
      res.on("end", () => {
        if (settled) return
        settled = true
        resolve({ status, location: null, contentType, body: Buffer.concat(chunks).toString("utf8") })
      })
      res.on("error", (err) => {
        if (!settled) reject(err)
      })
    })

    req.on("timeout", () => req.destroy(new Error("timeout")))
    req.on("error", reject)
    req.end()
  })
}

/**
 * L'image est chargée par le navigateur du destinataire : on vérifie aussi que
 * son hôte est public pour éviter de faire pointer le client vers un service
 * interne (SSRF côté client).
 */
async function sanitizeImage(preview: LinkPreview | null): Promise<LinkPreview | null> {
  if (!preview?.image) return preview
  const imageUrl = parseHttpUrl(preview.image)
  if (!imageUrl) return { ...preview, image: null }
  try {
    await resolvePublicAddress(imageUrl)
  } catch {
    return { ...preview, image: null }
  }
  return preview
}

async function fetchPreview(initial: URL): Promise<LinkPreview | null> {
  let current = initial
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const { address, family } = await resolvePublicAddress(current)
    const response = await requestOnce(current, address, family)

    if (response.location) {
      const next = parseHttpUrl(new URL(response.location, current).toString())
      if (!next) throw new UnsafeUrlError("Redirection non autorisée")
      current = next
      continue
    }
    if (!response.body) return null
    return sanitizeImage(parseLinkPreview(response.body, current))
  }
  return null
}

/**
 * Récupère l'aperçu d'une URL avec garde SSRF (http/https, IP publiques,
 * redirections revalidées, IP épinglée), timeout, taille max et cache Redis.
 */
export async function getLinkPreview(rawUrl: string): Promise<LinkPreview | null> {
  const url = parseHttpUrl(rawUrl)
  if (!url) throw new UnsafeUrlError("URL invalide")

  try {
    return await getCached(
      `unfurl:${url.toString()}`,
      async () => {
        const preview = await fetchPreview(url)
        // Évite de mettre en cache un échec pendant une heure.
        if (!preview) throw new Error("Aucun aperçu disponible")
        return preview
      },
      CACHE_TTL_SECONDS,
    )
  } catch (error) {
    if (error instanceof UnsafeUrlError) throw error
    log.warn({ err: error, errorCode: "INTEGRATION_ERROR" }, "Échec récupération aperçu de lien")
    return null
  }
}
