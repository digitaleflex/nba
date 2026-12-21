// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ReportBugDialog } from "@nba/components/report-bug-dialog"

const form = () => screen.getByRole("region", { name: "Signaler un bug" })

describe("ReportBugDialog", () => {
  it("garde son bouton déclencheur par défaut", async () => {
    render(<ReportBugDialog />)
    await userEvent.click(screen.getByRole("button", { name: "Signaler un bug" }))
    expect(await screen.findByRole("region", { name: "Signaler un bug" })).toBeInTheDocument()
    expect(screen.getByLabelText("Titre")).toBeInTheDocument()
  })

  it("peut être piloté de l'extérieur sans déclencheur", () => {
    const onOpenChange = vi.fn()
    render(<ReportBugDialog open onOpenChange={onOpenChange} hideTrigger />)
    expect(form()).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Signaler un bug" })).not.toBeInTheDocument()
  })
})
