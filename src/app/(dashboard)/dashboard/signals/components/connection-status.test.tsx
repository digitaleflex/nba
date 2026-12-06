// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from "vitest"
import { render, screen, act } from "@testing-library/react"
import { ConnectionStatus } from "./connection-status"

afterEach(() => {
  vi.useRealTimers()
})

describe("ConnectionStatus (#417)", () => {
  it("affiche En direct quand connecté", () => {
    render(<ConnectionStatus status="connected" onRefresh={() => {}} />)
    expect(screen.getByText("En direct")).toBeInTheDocument()
  })

  it("affiche Connexion… puis Hors ligne avec bouton Actualiser après 8 s", async () => {
    vi.useFakeTimers()
    const onRefresh = vi.fn()
    render(<ConnectionStatus status="connecting" onRefresh={onRefresh} delayMs={8000} />)

    expect(screen.getByText("Connexion…")).toBeInTheDocument()

    await act(async () => {
      vi.advanceTimersByTime(8000)
    })

    expect(screen.getByText(/Hors ligne/)).toBeInTheDocument()
    const btn = screen.getByRole("button", { name: "Actualiser" })
    expect(btn).toBeInTheDocument()

    await act(async () => {
      btn.click()
    })
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  it("revient à En direct quand la socket se rétablit", async () => {
    vi.useFakeTimers()
    const { rerender } = render(
      <ConnectionStatus status="connecting" onRefresh={() => {}} delayMs={8000} />
    )
    await act(async () => {
      vi.advanceTimersByTime(8000)
    })
    expect(screen.getByText(/Hors ligne/)).toBeInTheDocument()

    rerender(<ConnectionStatus status="connected" onRefresh={() => {}} />)
    expect(screen.getByText("En direct")).toBeInTheDocument()
  })
})
