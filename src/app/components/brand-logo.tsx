import { BrandMark } from "./brand-mark"

/* Symbole + nom en condensé capitales (voix « affirmation » de la charte). */
export function BrandLogo({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <BrandMark className={compact ? "size-7" : "size-7 shrink-0"} />
      {!compact && (
        <span className="font-display text-lg leading-none text-foreground">
          <span className="text-primary">Never</span>BrokeAgain
        </span>
      )}
      <span className="sr-only">NeverBrokeAgain</span>
    </span>
  )
}
