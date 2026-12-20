"use client"

import { type ReactNode } from "react"
import { usePathname } from "next/navigation"
import { motion, useReducedMotion } from "motion/react"

/**
 * Transition d'entrée entre les pages (#287).
 *
 * Fondu + glissement vertical de 10 px, 200 ms, ease-out. La clé est le
 * pathname : les changements de query (?tab=, ?view=) ne déclenchent pas
 * d'animation. `prefers-reduced-motion` désactive tout.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const reduce = useReducedMotion()

  return (
    <motion.div
      key={pathname}
      initial={reduce ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : { duration: 0.2, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  )
}
