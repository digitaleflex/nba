"use client"

import { useEffect } from "react"
import Link from "next/link"
import { TriangleAlert, RefreshCw, Home } from "lucide-react"
import { AutoRetryCountdown } from "@nba/components/auto-retry-countdown"
import { SUPPORT_EMAIL } from "@nba/lib/constants"
import { BrandMark } from "@nba/app/components/brand-mark"

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { if (process.env.NODE_ENV === "development") console.error(error) }, [error])

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--color-primary)_0%,_transparent_50%)] opacity-[0.03] pointer-events-none" />
      <div className="w-full max-w-sm text-center space-y-8">
        <div className="inline-flex size-16 items-center justify-center rounded-md bg-destructive/10 ring-1 ring-destructive/20">
          <TriangleAlert className="size-8 text-destructive" />
        </div>
        <div className="flex items-center justify-center gap-2">
          <BrandMark className="size-5" />
          <p className="label-mono text-muted-foreground">SignauxX</p>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">500</h1>
          <p className="text-lg font-semibold">Erreur serveur</p>
          <p className="text-sm text-muted-foreground voice-serif">
            Une erreur inattendue est survenue de notre côté. Pas d&rsquo;inquiétude, tes données sont en sécurité. Nous rétablissons ton accès automatiquement.
          </p>
          {error.digest && (
            <p className="text-xs text-muted-foreground mt-3 font-mono">
              Code d&rsquo;erreur : {error.digest}
            </p>
          )}
        </div>
        <div className="flex flex-col items-center gap-4">
          <div className="flex gap-3 justify-center">
            <button
              onClick={reset}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/80 transition-colors cursor-pointer"
            >
              <RefreshCw className="size-4" />
              Réessayer
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors"
            >
              <Home className="size-4" />
              Accueil
            </Link>
          </div>
          <AutoRetryCountdown onRetry={reset} label="Nouvelle tentative" />
          <a
            href={`mailto:${SUPPORT_EMAIL}?subject=Erreur%20${error.digest ?? ""}`}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors underline underline-offset-2"
          >
            Contacter le support
          </a>
        </div>
      </div>
    </div>
  )
}
