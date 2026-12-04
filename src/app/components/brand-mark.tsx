/* Symbole de la marque : cercle ouvert d'où sort le signal.
   Version encre sur papier (clair), version blanche sur nuit (sombre). */
export function BrandMark({ className = "size-14" }: { className?: string }) {
  return (
    <span className={`inline-flex ${className}`} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/symbole.svg" alt="" className="size-full dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/symbole-blanc.svg" alt="" className="hidden size-full dark:block" />
    </span>
  )
}
