"use client"

import { useEffect, useState } from "react"
import { extractFirstUrl, type LinkPreview } from "@nba/lib/link-preview"
import { Link2 } from "lucide-react"

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

/**
 * Carte d'aperçu (titre / description / image) pour la première URL d'un
 * message. Le fetch est fait côté serveur via `/api/messages/unfurl`.
 */
export function LinkPreviewCard({ content }: { content: string }) {
  const url = extractFirstUrl(content)
  const [data, setData] = useState<{ url: string; preview: LinkPreview | null } | null>(null)
  const [failedImage, setFailedImage] = useState<string | null>(null)

  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    fetch(`/api/messages/unfurl?url=${encodeURIComponent(url)}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { preview?: LinkPreview | null } | null) => {
        if (!controller.signal.aborted) {
          setData({ url, preview: payload?.preview ?? null })
        }
      })
      .catch(() => {})
    return () => controller.abort()
  }, [url])

  const preview = data && data.url === url ? data.preview : null
  if (!url || !preview) return null

  return (
    <a
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-2 block max-w-sm overflow-hidden rounded-md border border-border bg-background text-foreground transition-colors hover:bg-muted/50"
    >
      {preview.image && failedImage !== preview.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={preview.image}
          alt=""
          loading="lazy"
          className="h-32 w-full object-cover"
          onError={() => setFailedImage(preview.image)}
        />
      )}
      <div className="space-y-1 p-2.5">
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <Link2 className="size-3 shrink-0" />
          <span className="truncate">{preview.siteName || hostOf(preview.url)}</span>
        </p>
        {preview.title && <p className="line-clamp-2 text-sm font-medium">{preview.title}</p>}
        {preview.description && (
          <p className="line-clamp-2 text-xs text-muted-foreground">{preview.description}</p>
        )}
      </div>
    </a>
  )
}
