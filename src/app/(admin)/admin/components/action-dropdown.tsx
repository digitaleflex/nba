"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { MoreHorizontal } from "lucide-react"
import { cn } from "@nba/design-system"

export interface ActionItem {
  id: string
  label: string
  icon?: ReactNode
  destructive?: boolean
  onSelect: () => void
}

const PANEL_WIDTH = 208

/**
 * Menu d'actions contextuelles (#222).
 *
 * Simple disclosure (pas de `role="menu"`) : les actions restent des boutons
 * atteignables au Tab, sans ARIA de menu incomplet. Le panneau est rendu en
 * portail (`position: fixed`) pour ne pas être rogné par les conteneurs
 * `overflow` des tableaux. Escape, clic extérieur et défilement le ferment.
 */
export function ActionDropdown({ actions, label = "Actions", disabled }: { actions: ActionItem[]; label?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const toggle = () => {
    if (open) {
      setOpen(false)
      return
    }
    const r = buttonRef.current?.getBoundingClientRect()
    if (!r) return
    setPos({
      top: Math.min(r.bottom + 4, window.innerHeight - 320),
      left: Math.max(8, Math.min(r.right - PANEL_WIDTH, window.innerWidth - PANEL_WIDTH - 8)),
    })
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const onPointer = (e: MouseEvent) => {
      const target = e.target as Node
      if (!panelRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false) }
    const onScroll = () => setOpen(false)
    document.addEventListener("mousedown", onPointer)
    document.addEventListener("keydown", onKey)
    window.addEventListener("scroll", onScroll, true)
    window.addEventListener("resize", onScroll)
    return () => {
      document.removeEventListener("mousedown", onPointer)
      document.removeEventListener("keydown", onKey)
      window.removeEventListener("scroll", onScroll, true)
      window.removeEventListener("resize", onScroll)
    }
  }, [open])

  if (actions.length === 0) return null

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={label}
        disabled={disabled}
        onClick={toggle}
        className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <MoreHorizontal className="size-4" aria-hidden="true" />
      </button>
      {open && pos && createPortal(
        <div
          ref={panelRef}
          style={{ position: "fixed", top: pos.top, left: pos.left, width: PANEL_WIDTH }}
          className="z-50 rounded-lg border bg-card p-1 shadow-lg"
        >
          {actions.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => { setOpen(false); a.onSelect() }}
              className={cn(
                "w-full flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs hover:bg-muted/60 cursor-pointer",
                a.destructive ? "text-destructive" : "text-foreground",
              )}
            >
              {a.icon}
              {a.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
