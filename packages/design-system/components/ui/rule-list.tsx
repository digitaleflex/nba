"use client"

import * as React from "react"
import { cn } from "../../lib/utils"

/**
 * Registre — listes en filets (REG-16 / #424).
 * Lignes séparées par un filet fin, sans fond ni rayon.
 * Theme-aware : `border-border/40` suit `--color-border`
 * (clair `rgb(10 22 40 / 0.18)`, sombre `rgb(255 255 255 / 0.14)`).
 */

function RuleList({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="rule-list"
      role="list"
      className={cn("border-t border-border/40", className)}
      {...props}
    />
  )
}

function RuleRow({
  className,
  ...props
}: React.ComponentProps<"div"> & { href?: never }) {
  return (
    <div
      data-slot="rule-row"
      role="listitem"
      className={cn(
        "border-b border-border/40 py-3",
        "transition-colors hover:bg-muted/30",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-inset",
        className
      )}
      {...props}
    />
  )
}

function FiletDivider({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="filet-divider"
      aria-hidden="true"
      className={cn("border-b border-border/40", className)}
      {...props}
    />
  )
}

// Alias demandés par la mission (#424) : List = RuleList.
const List = RuleList

export { RuleList, RuleRow, FiletDivider, List }
