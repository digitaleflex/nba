// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest"
import { renderHook } from "@testing-library/react"

const toastMock = vi.hoisted(() => vi.fn())
vi.mock("sonner", () => ({ toast: toastMock }))

import { DRAFT_PREFIX, sanitizeDraft, useFormDraft } from "./use-form-draft"

beforeEach(() => {
  localStorage.clear()
  toastMock.mockClear()
})

describe("useFormDraft (#154)", () => {
  it("retire récursivement les champs sensibles avant persistance", () => {
    const data = {
      name: "Jean",
      password: "secret",
      nested: { token: "abc", city: "Paris" },
      items: [{ cvv: "123", label: "x" }],
    }
    expect(sanitizeDraft(data)).toEqual({
      name: "Jean",
      nested: { city: "Paris" },
      items: [{ label: "x" }],
    })
  })

  it("prévient une fois quand un brouillon est restauré", () => {
    localStorage.setItem(`${DRAFT_PREFIX}trade`, JSON.stringify({ pair: "XAUUSD" }))
    renderHook(() => useFormDraft("trade", { pair: "XAUUSD" }))
    expect(toastMock).toHaveBeenCalledTimes(1)
    expect(toastMock.mock.calls[0][0]).toBe("Brouillon restauré")
  })

  it("ne prévient pas sans brouillon", () => {
    renderHook(() => useFormDraft("vide", { a: 1 }))
    expect(toastMock).not.toHaveBeenCalled()
  })

  it("synchronise le brouillon modifié dans un autre onglet", () => {
    const received: unknown[] = []
    renderHook(() => useFormDraft("msg", { text: "" }, 1000, {
      onExternalChange: (d) => received.push(d),
    }))
    window.dispatchEvent(new StorageEvent("storage", {
      key: `${DRAFT_PREFIX}msg`,
      newValue: JSON.stringify({ text: "depuis l'autre onglet" }),
    }))
    expect(received).toEqual([{ text: "depuis l'autre onglet" }])
  })

  it("ignore les modifications des autres clés", () => {
    const received: unknown[] = []
    renderHook(() => useFormDraft("msg", { text: "" }, 1000, {
      onExternalChange: (d) => received.push(d),
    }))
    window.dispatchEvent(new StorageEvent("storage", {
      key: `${DRAFT_PREFIX}autre`,
      newValue: JSON.stringify({ text: "x" }),
    }))
    expect(received).toHaveLength(0)
  })
})
