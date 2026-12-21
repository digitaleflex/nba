/**
 * Helpers purs (sans dépendance Node) pour l'aperçu de liens : extraction
 * d'URL, classification d'adresses IP, parsing des métadonnées Open Graph.
 * Le fetch réseau sécurisé vit dans `lib/services/link-preview.ts`.
 */

export interface LinkPreview {
  url: string
  title: string | null
  description: string | null
  image: string | null
  siteName: string | null
}

const URL_RE = /https?:\/\/[^\s<>"']+/gi

/** Extrait toutes les URLs http(s) d'un texte (dédupliquées, ponctuation retirée). */
export function extractUrls(text: string): string[] {
  const seen = new Set<string>()
  const urls: string[] = []
  for (const match of text.match(URL_RE) ?? []) {
    const cleaned = trimTrailingPunctuation(match)
    if (!cleaned || seen.has(cleaned)) continue
    seen.add(cleaned)
    urls.push(cleaned)
  }
  return urls
}

export function extractFirstUrl(text: string): string | null {
  return extractUrls(text)[0] ?? null
}

function trimTrailingPunctuation(url: string): string {
  let out = url.replace(/[.,;:!?]+$/, "")
  // Une parenthèse fermante finale est presque toujours de la ponctuation,
  // sauf si l'URL contient une parenthèse ouvrante (cas rare mais valide).
  while (out.endsWith(")") && !out.includes("(")) out = out.slice(0, -1)
  return out
}

/**
 * Valide une URL à unfurl : http(s) uniquement, pas d'identifiants embarqués,
 * ports standards (80/443) seulement.
 */
export function parseHttpUrl(raw: string): URL | null {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    return null
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null
  if (url.username || url.password) return null
  if (url.port && url.port !== "80" && url.port !== "443") return null
  if (!url.hostname) return null
  return url
}

// ── IP publique ou privée ────────────────────────────────────────────────────

export function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".")
  if (parts.length !== 4) return true
  const n = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN))
  if (n.some((x) => Number.isNaN(x) || x < 0 || x > 255)) return true
  const [a, b, c] = n
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true // link-local + métadonnées cloud
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true // CGNAT
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true
  if (a === 198 && (b === 18 || b === 19)) return true
  if (a === 198 && b === 51 && c === 100) return true
  if (a === 203 && b === 0 && c === 113) return true
  if (a >= 224) return true // multicast, réservé, broadcast
  return false
}

function parseIpv6(ip: string): number[] | null {
  let s = ip.toLowerCase()
  if (s.startsWith("[") && s.endsWith("]")) s = s.slice(1, -1)
  if (s.includes("%")) s = s.split("%")[0]

  const v4 = s.match(/(\d+\.\d+\.\d+\.\d+)$/)
  let tail: number[] = []
  if (v4) {
    const parts = v4[1].split(".").map(Number)
    if (parts.some((p) => p < 0 || p > 255)) return null
    tail = [(parts[0] << 8) | parts[1], (parts[2] << 8) | parts[3]]
    s = s.slice(0, s.length - v4[1].length).replace(/:$/, "")
  }

  const halves = s.split("::")
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(":") : []
  const rest = halves.length === 2 && halves[1] ? halves[1].split(":") : []
  const parse = (groups: string[]) => groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN))
  const headNums = parse(head)
  const restNums = parse(rest)
  if ([...headNums, ...restNums].some((n) => Number.isNaN(n))) return null

  if (halves.length === 2) {
    const missing = 8 - headNums.length - restNums.length - tail.length
    if (missing < 0) return null
    return [...headNums, ...Array<number>(missing).fill(0), ...restNums, ...tail]
  }
  const nums = [...headNums, ...tail]
  return nums.length === 8 ? nums : null
}

function isPrivateIpv6(nums: number[]): boolean {
  const [a, b, c, d, e, f, g, h] = nums
  const ipv4 = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`
  const zeroPrefix = a === 0 && b === 0 && c === 0 && d === 0 && e === 0

  if (nums.every((n) => n === 0)) return true // ::
  if (zeroPrefix && f === 0 && g === 0 && h === 1) return true // ::1
  if (zeroPrefix && f === 0xffff) return isPrivateIpv4(ipv4(g, h)) // ::ffff:x
  if (zeroPrefix && f === 0) return true // ::x (compatibilité IPv4 dépréciée)
  if (a === 0x64 && b === 0xff9b && c === 0 && d === 0 && e === 0 && f === 0) {
    return isPrivateIpv4(ipv4(g, h)) // NAT64
  }
  if ((a & 0xfe00) === 0xfc00) return true // fc00::/7 unique local
  if ((a & 0xffc0) === 0xfe80) return true // fe80::/10 link-local
  if ((a & 0xff00) === 0xff00) return true // ff00::/8 multicast
  if (a === 0x2001 && b === 0x0db8) return true // 2001:db8::/32 doc
  if (a === 0x2002) return isPrivateIpv4(ipv4(b, c)) // 6to4
  return false
}

/**
 * Indique si une IP est privée/réservée. Fail-closed : une valeur qui n'est
 * pas une IP valide est considérée comme privée.
 */
export function isPrivateIp(ip: string): boolean {
  const value = ip.trim()
  if (value.includes(":")) {
    const nums = parseIpv6(value)
    return nums ? isPrivateIpv6(nums) : true
  }
  return isPrivateIpv4(value)
}

// ── Parsing HTML / Open Graph ────────────────────────────────────────────────

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
}

export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (full, entity: string) => {
    if (entity.startsWith("#")) {
      const hex = entity[1]?.toLowerCase() === "x"
      const code = parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10)
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return full
      try {
        return String.fromCodePoint(code)
      } catch {
        return full
      }
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? full
  })
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g
  let m: RegExpExecArray | null
  while ((m = re.exec(tag))) {
    attrs[m[1].toLowerCase()] = decodeHtmlEntities(m[3] ?? m[4] ?? m[5] ?? "")
  }
  return attrs
}

function clean(value: string | null | undefined, max: number): string | null {
  if (!value) return null
  const normalized = decodeHtmlEntities(value).replace(/\s+/g, " ").trim()
  if (!normalized) return null
  return normalized.length > max ? `${normalized.slice(0, max - 1)}…` : normalized
}

function resolveHttpUrl(candidate: string | null, base: URL): string | null {
  if (!candidate) return null
  try {
    const url = new URL(candidate, base)
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null
  } catch {
    return null
  }
}

/**
 * Extrait titre, description, image et nom de site des métadonnées Open Graph /
 * Twitter Card, avec repli sur `<title>` et `<meta name="description">`.
 */
export function parseLinkPreview(html: string, baseUrl: string | URL): LinkPreview | null {
  let base: URL
  try {
    base = typeof baseUrl === "string" ? new URL(baseUrl) : baseUrl
  } catch {
    return null
  }

  const meta = new Map<string, string>()
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attrs = parseAttributes(tag)
    const key = (attrs.property ?? attrs.name ?? "").toLowerCase()
    const content = attrs.content
    if (key && content && !meta.has(key)) meta.set(key, content)
  }

  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? null

  const title = clean(
    meta.get("og:title") ?? meta.get("twitter:title") ?? titleTag,
    200,
  )
  const description = clean(
    meta.get("og:description") ?? meta.get("twitter:description") ?? meta.get("description"),
    300,
  )
  const image = resolveHttpUrl(
    meta.get("og:image") ?? meta.get("og:image:url") ?? meta.get("twitter:image") ?? meta.get("twitter:image:src") ?? null,
    base,
  )
  const siteName = clean(meta.get("og:site_name"), 100)

  if (!title && !description && !image) return null
  return { url: base.toString(), title, description, image, siteName }
}
