import Link from "next/link"
import { ShieldX, Mail, ArrowLeft } from "lucide-react"
import { BrandMark } from "@nba/app/components/brand-mark"

interface BlockedPageProps {
  searchParams: Promise<{ reason?: string; status?: string; at?: string }>
}

const STATUS_COPY: Record<string, { title: string; message: string }> = {
  banned: {
    title: "Compte suspendu",
    message:
      "Ton compte a été suspendu suite à un manquement aux conditions d'utilisation. Tu peux contester cette décision auprès de notre équipe.",
  },
  inactive: {
    title: "Compte désactivé",
    message:
      "Ton compte est actuellement désactivé. Contacte notre équipe pour réactiver ton accès.",
  },
  deleted: {
    title: "Compte supprimé",
    message:
      "Ton compte a bien été supprimé. Si tu souhaites recréer un compte, tu devras attendre 72h après la suppression.",
  },
}

function formatTimestamp(at?: string): string | null {
  if (!at) return null
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return null
  // Horodatage à la seconde près, en heure locale de l'utilisateur.
  return d.toLocaleString("fr-FR", {
    dateStyle: "long",
    timeStyle: "medium",
  })
}

export default async function BlockedPage({ searchParams }: BlockedPageProps) {
  const { reason, status, at } = await searchParams
  const copy = STATUS_COPY[status ?? ""] ?? {
    title: "Accès temporairement indisponible",
    message:
      "Ton compte ne peut pas se connecter pour le moment. Notre équipe peut t'aider à résoudre la situation.",
  }
  const timestamp = formatTimestamp(at)

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--color-primary)_0%,_transparent_50%)] opacity-[0.03] pointer-events-none" />
      <div className="w-full max-w-md text-center space-y-8">
        <div className="inline-flex size-16 items-center justify-center rounded-md bg-warning/10 ring-1 ring-warning/20">
          <ShieldX className="size-8 text-warning" />
        </div>
        <div className="flex items-center justify-center gap-2">
          <BrandMark className="size-5" />
          <p className="label-mono text-muted-foreground">SignauxX</p>
        </div>
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">{copy.title}</h1>
          <p className="text-sm text-muted-foreground voice-serif">{copy.message}</p>
          {timestamp && (
            <p className="text-xs text-muted-foreground mt-2 rounded-lg bg-muted/40 px-3 py-2">
              Intervention effectuée le {timestamp}
            </p>
          )}
          {reason && (
            <p className="text-xs text-muted-foreground mt-2 rounded-lg bg-muted/40 px-3 py-2">
              Motif : {reason}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3 justify-center">
          <Link
            href="/support"
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/80 transition-colors"
          >
            <Mail className="size-4" />
            Contacter le support
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground hover:bg-muted transition-colors"
          >
            <ArrowLeft className="size-4" />
            Retour à la connexion
          </Link>
        </div>
      </div>
    </div>
  )
}
