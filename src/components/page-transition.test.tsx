// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"

const state = vi.hoisted(() => ({ reduce: false }))

vi.mock("motion/react", () => ({
  useReducedMotion: () => state.reduce,
  motion: {
    div: ({ children, initial, animate, transition, ...rest }: {
      children?: React.ReactNode
      initial?: unknown
      animate?: unknown
      transition?: unknown
    }) => (
      <div
        data-initial={JSON.stringify(initial ?? null)}
        data-animate={JSON.stringify(animate ?? null)}
        data-transition={JSON.stringify(transition ?? null)}
        {...rest}
      >
        {children}
      </div>
    ),
  },
}))

vi.mock("next/navigation", () => ({ usePathname: () => "/dashboard" }))

import { PageTransition } from "./page-transition"

describe("PageTransition (#287)", () => {
  it("anime l'entrée par défaut (200 ms)", () => {
    state.reduce = false
    render(<PageTransition><p>contenu</p></PageTransition>)
    const wrapper = screen.getByText("contenu").parentElement!
    expect(wrapper.getAttribute("data-initial")).toContain("opacity")
    expect(wrapper.getAttribute("data-transition")).toContain("0.2")
  })

  it("n'anime rien si prefers-reduced-motion", () => {
    state.reduce = true
    render(<PageTransition><p>calme</p></PageTransition>)
    const wrapper = screen.getByText("calme").parentElement!
    expect(wrapper.getAttribute("data-initial")).toBe("false")
    expect(wrapper.getAttribute("data-transition")).toContain("\"duration\":0")
  })
})
