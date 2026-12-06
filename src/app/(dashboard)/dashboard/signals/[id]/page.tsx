import { notFound, redirect } from "next/navigation"
import { prisma } from "@nba/lib/db"
import { getServerSession } from "@nba/lib/get-session"
import { canViewSignal } from "@nba/modules/signals/policies/signal-policy"
import { Card, CardContent, Badge, Page, PageHeader } from "@nba/design-system"
import { Calendar, User, ChevronLeft } from "lucide-react"
import { MarkdownMessage } from "@nba/lib/markdown"
import Link from "next/link"
import { SignalActions } from "./components/signal-actions"
import { FirstSignalJournalGuide } from "@nba/components/guides/first-signal-journal-guide"

export default async function SignalDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  
  const session = await getServerSession()
  if (!session) {
    redirect("/login")
  }

  // Fetch the signal, favorite/archive/taken status and approved access requests in parallel
  const [signal, favorite, archive, taken, approvedRequests, userDb] = await Promise.all([
    prisma.signal.findUnique({
      where: { id },
      include: {
        creator: { select: { name: true } },
        audience: { include: { plan: true } }
      }
    }),
    prisma.signalFavorite.findUnique({
      where: {
        signalId_userId: {
          signalId: id,
          userId: session.user.id
        }
      }
    }),
    prisma.signalArchive.findUnique({
      where: {
        signalId_userId: {
          signalId: id,
          userId: session.user.id
        }
      }
    }),
    prisma.signalTaken.findUnique({
      where: {
        signalId_userId: {
          signalId: id,
          userId: session.user.id
        }
      }
    }),
    prisma.accessRequest.findMany({
      where: { userId: session.user.id, status: "APPROVED" },
      select: { planId: true }
    }),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { role: { select: { name: true } } }
    })
  ])

  const isUserAdmin = userDb?.role?.name === "ADMIN" || userDb?.role?.name === "SUPER_ADMIN"
  const userPlanIds = new Set(approvedRequests.map((r) => r.planId))

  if (!signal || signal.deletedAt) {
    notFound()
  }

  // Check access policy
  const canView = await canViewSignal(session.user.id, signal.id)
  if (!canView) {
    redirect("/dashboard/signals")
  }

  // Record a read event for this signal
  try {
    await prisma.signalRead.upsert({
      where: {
        signalId_userId: {
          signalId: signal.id,
          userId: session.user.id
        }
      },
      create: {
        signalId: signal.id,
        userId: session.user.id,
        viewCount: 1
      },
      update: {
        viewCount: { increment: 1 }
      }
    })
  } catch (err) {
    console.error("Failed to record read:", err)
  }

  return (
    <Page maxWidth="4xl" gap={6}>
      <Link href="/dashboard/signals" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors min-h-[44px] py-2 -ml-2 px-2 rounded-lg active:bg-muted">
        <ChevronLeft className="size-4" />
        Retour au flux
      </Link>

      <PageHeader title="Signal" />

      <Card className="relative overflow-hidden border border-primary/20 bg-card">
        <div className="absolute inset-y-0 left-0 w-1 bg-primary sm:w-1.5" />
        <CardContent className="p-4 sm:p-6 space-y-4 sm:space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/40 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Calendar className="size-4" />
                  {signal.publishedAt ? new Date(signal.publishedAt).toLocaleString("fr-FR", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  }) : "À l'instant"}
                </span>
                <span>•</span>
                <span className="flex items-center gap-1">
                  <User className="size-4" />
                  Par : Never Broke Again
                </span>
              </div>
            </div>

            <Badge variant="outline" className="border-primary/20 bg-primary/5 text-primary tracking-wider font-extrabold uppercase py-0.5 px-2">
              Signal officiel
            </Badge>
          </div>

          {/* Body Content */}
          <div className="text-base font-medium text-foreground whitespace-pre-wrap leading-relaxed space-y-3 break-words">
            <MarkdownMessage content={signal.content} />
          </div>

          {/* Interactive Actions for Favorite, Archive, Share, Print */}
          <SignalActions 
            signalId={signal.id}
            signalContent={signal.content}
            initialFavorited={!!favorite} 
            initialArchived={!!archive}
            initialTaken={!!taken}
          />

          <div className="flex flex-col sm:flex-row gap-2">
            {/* Journal : lien rapide vers le formulaire de trade */}
            <Link
              id="journal-from-signal-btn"
              href={`/dashboard/journal?tab=trades&signalId=${signal.id}`}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary/10 hover:bg-primary/20 border border-primary/20 py-3 text-sm font-medium text-primary transition-colors min-h-[44px]"
            >
              📓 Journaliser en détail
            </Link>
            <Link
              href="/dashboard/signals/tracking"
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-muted hover:bg-muted/80 border border-border py-3 text-sm font-medium text-muted-foreground transition-colors min-h-[44px]"
            >
              📈 Mon tracking
            </Link>
          </div>

          {/* Graphics Gallery */}
          {Array.isArray(signal.imageUrls) && (signal.imageUrls as string[]).length > 0 ? (
            <div className="space-y-4 pt-2">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Graphiques joints</h3>
              <div className="grid gap-4">
                {(signal.imageUrls as string[]).map((url, idx) => (
                  <div key={idx} className="relative overflow-hidden rounded-md border bg-muted/10 h-[300px] sm:h-[400px] md:h-[500px] lg:h-[600px] w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/files/${url}`}
                      alt={`Graphique ${idx + 1}`}
                      loading={idx === 0 ? "eager" : "lazy"}
                      className="absolute inset-0 w-full h-full object-contain"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : signal.imageUrl ? (
            <div className="space-y-4 pt-2">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Graphique joint</h3>
              <div className="relative overflow-hidden rounded-md border bg-muted/10 h-[300px] sm:h-[400px] md:h-[500px] lg:h-[600px] w-full">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/files/${signal.imageUrl}`}
                  alt="Graphique du signal"
                  loading="eager"
                  className="absolute inset-0 w-full h-full object-contain"
                />
              </div>
            </div>
          ) : null}

          {/* Target Audience Groups */}
          {signal?.audience && signal.audience.length > 0 && (
            <div className="border-t border-border/20 pt-4 space-y-2">
              <h4 className="text-xs font-semibold text-muted-foreground">
                {isUserAdmin ? "Groupes ciblés" : "Ta section"}
              </h4>
              <div className="flex flex-wrap gap-2">
                {signal.audience
                  .filter((a) => isUserAdmin || userPlanIds.has(a.planId))
                  .map((a) => (
                    <Badge key={a.plan.name} variant="secondary" className="px-2 py-0.5">
                      {a.plan.name}
                    </Badge>
                  ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      <FirstSignalJournalGuide />
    </Page>
  )
}
