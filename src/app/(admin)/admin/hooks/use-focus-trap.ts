"use client"

import { useEffect, useRef, type RefObject } from "react"

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea, input:not([type="hidden"]):not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => el.offsetParent !== null,
  )
}

interface UseFocusTrapOptions {
  /** Appelé sur Escape (ex : fermer la modale). */
  onEscape?: () => void
}

/**
 * Piège le focus clavier dans `ref` tant que `active` est vrai (#285).
 *
 * - focus initial sur le premier élément focusable (ou le conteneur lui-même),
 * - Tab / Maj+Tab bouclent à l'intérieur,
 * - Escape appelle `onEscape`,
 * - à la désactivation, le focus revient à l'élément précédent
 *   (seulement s'il est encore dans le conteneur).
 *
 * Source unique pour les panneaux custom (`admin-context-panel`,
 * `signal-editor`) : le `Dialog` du design-system piège déjà nativement
 * (base-ui), inutile de le recouvrir.
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  options?: UseFocusTrapOptions,
) {
  const previousFocus = useRef<HTMLElement | null>(null)
  const onEscapeRef = useRef(options?.onEscape)
  useEffect(() => {
    onEscapeRef.current = options?.onEscape
  }, [options?.onEscape])

  useEffect(() => {
    if (!active) return
    previousFocus.current = document.activeElement as HTMLElement | null
    const box = ref.current

    const first = box ? focusableIn(box)[0] : undefined
    ;(first ?? box)?.focus()

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onEscapeRef.current?.()
        return
      }
      if (e.key !== "Tab") return
      const container = ref.current ?? box
      if (!container) return
      const items = focusableIn(container)
      if (items.length === 0) {
        e.preventDefault()
        container.focus()
        return
      }
      const firstEl = items[0]
      const lastEl = items[items.length - 1]
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault()
        lastEl.focus()
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault()
        firstEl.focus()
      }
    }

    document.addEventListener("keydown", handleKey)
    return () => {
      document.removeEventListener("keydown", handleKey)
      const prev = previousFocus.current
      const stillInside = box && (box.contains(document.activeElement) || document.activeElement === document.body)
      if (prev && prev.isConnected && stillInside) prev.focus?.()
    }
  }, [active, ref])
}
