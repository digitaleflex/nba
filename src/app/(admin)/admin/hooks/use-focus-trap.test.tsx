// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import { useRef, useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useFocusTrap } from "./use-focus-trap"

function DialogContent({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useFocusTrap(ref, true, { onEscape: onClose })
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label="Test" tabIndex={-1}>
      <button>Premier</button>
      <button>Dernier</button>
    </div>
  )
}

function Wrapper({ onEscape }: { onEscape?: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div>
      <button onClick={() => setOpen(true)}>Ouvrir</button>
      {open && (
        <DialogContent
          onClose={() => {
            onEscape?.()
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

function stubVisible(el: HTMLElement) {
  Object.defineProperty(el, "offsetParent", { value: document.body, configurable: true })
}

describe("useFocusTrap (#285)", () => {
  it("boucle Tab / Maj+Tab à l'intérieur de la modale", async () => {
    const user = userEvent.setup()
    render(<Wrapper />)
    await user.click(screen.getByText("Ouvrir"))
    for (const b of screen.getAllByRole("button")) stubVisible(b as HTMLElement)

    screen.getByText("Premier").focus()
    await user.tab()
    expect(document.activeElement?.textContent).toBe("Dernier")
    await user.tab()
    expect(document.activeElement?.textContent).toBe("Premier")
    await user.tab({ shift: true })
    expect(document.activeElement?.textContent).toBe("Dernier")
  })

  it("Escape appelle onEscape et le focus revient sur l'ouvreur", async () => {
    const user = userEvent.setup()
    const onEscape = vi.fn()
    render(<Wrapper onEscape={onEscape} />)
    await user.click(screen.getByText("Ouvrir"))
    for (const b of screen.getAllByRole("button")) stubVisible(b as HTMLElement)

    await user.keyboard("{Escape}")
    expect(onEscape).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(document.activeElement?.textContent).toBe("Ouvrir")
  })
})
