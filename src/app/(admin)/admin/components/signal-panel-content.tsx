"use client"

import { Badge, cn } from "@nba/design-system"
import { SignalDeliveryDashboard } from "./signal-delivery-dashboard"

interface SignalPanelContentProps {
  data: any
  onZoomImage: (url: string) => void
}

export function SignalPanelContent({ data, onZoomImage }: SignalPanelContentProps) {
  const imageList: string[] = Array.isArray(data.imageUrls) && data.imageUrls.length > 0
    ? data.imageUrls
    : data.imageUrl
      ? [data.imageUrl]
      : []

  return (
    <div className="space-y-6 text-xs">
      <div className="grid grid-cols-2 gap-4 border-b pb-4">
        <div>
          <span className="text-xs text-muted-foreground uppercase">Créateur</span>
          <p className="font-semibold text-foreground mt-0.5">{data.creator?.name || "Admin"}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground uppercase">Statut du Signal</span>
          <div className="mt-0.5">
            <Badge
              variant="outline"
              className={cn(
                data.status === "PUBLISHED" && "bg-success/10 text-success border-success/20",
                data.status === "DRAFT" && "bg-neutral-500/10 text-neutral-400 border-neutral-500/20",
                data.status === "ARCHIVED" && "bg-destructive/10 text-destructive border-destructive/20"
              )}
            >
              {data.status}
            </Badge>
          </div>
        </div>
        <div>
          <span className="text-xs text-muted-foreground uppercase">Date de création</span>
          <p className="font-semibold text-foreground mt-0.5">
            {new Date(data.createdAt).toLocaleDateString("fr-FR")}
          </p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground uppercase">Date de publication</span>
          <p className="font-semibold text-foreground mt-0.5">
            {data.publishedAt ? new Date(data.publishedAt).toLocaleDateString("fr-FR") : "Non publié"}
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <span className="text-xs text-muted-foreground uppercase">Contenu du message</span>
        <div className="p-4 rounded-md bg-neutral-100/50 dark:bg-neutral-900/50 border whitespace-pre-wrap leading-relaxed text-xs">
          {data.content}
        </div>
      </div>

      {imageList.length > 0 && (
        <div className="space-y-2">
          <span className="text-xs text-muted-foreground uppercase font-semibold">
            {imageList.length > 1 ? "Graphiques attachés" : "Graphique attaché"}
          </span>
          <div className={cn(
            "grid gap-2",
            imageList.length === 1 ? "grid-cols-1" : "grid-cols-2"
          )}>
            {imageList.map((url, idx) => (
              <div key={idx} className="border rounded-md overflow-hidden bg-neutral-100 dark:bg-neutral-900">
                <img 
                  src={`/api/files/${url}`} 
                  alt={`Signal graphique ${idx + 1}`} 
                  className="w-full h-auto max-h-56 object-contain cursor-zoom-in hover:opacity-90 transition-opacity" 
                  onClick={() => onZoomImage(`/api/files/${url}`)}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {data.status === "PUBLISHED" && (
        <div className="border-t pt-4">
          <SignalDeliveryDashboard signalId={data.id} />
        </div>
      )}
    </div>
  )
}
