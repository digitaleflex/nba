"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

export const DRAFT_PREFIX = "nba_draft_"

/** Champs jamais persistés (mot de passe, jetons, données bancaires…). */
const SENSITIVE_KEY = /pass(word)?|secret|token|otp|pin|cvv|card|iban|rib/i

/** Retire récursivement les champs sensibles avant persistance (#154). */
export function sanitizeDraft<T>(data: T): T {
  if (data === null || typeof data !== "object") return data
  if (Array.isArray(data)) return data.map((v) => sanitizeDraft(v)) as unknown as T
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (SENSITIVE_KEY.test(key)) continue
    out[key] = value && typeof value === "object" ? sanitizeDraft(value) : value
  }
  return out as T
}

export function getDraft<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`${DRAFT_PREFIX}${key}`)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch { return null }
}

/**
 * Persiste `data` (débouncé) et restaure l'utilisateur au montage.
 *
 * Les formulaires récupèrent leur brouillon via `getDraft(key)` au montage :
 * si un brouillon existait, on prévient une seule fois avec un toast
 * « Brouillon restauré » (#154). Les champs sensibles sont retirés
 * automatiquement avant écriture.
 */
export function useFormDraft<T extends Record<string, unknown>>(
  key: string | null | undefined,
  data: T,
  debounceMs = 1000,
  options?: { onExternalChange?: (draft: T) => void },
) {
  const storageKey = key ? `${DRAFT_PREFIX}${key}` : null
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const prevRef = useRef<string>("")
  const restoredNotified = useRef(false)
  const externalRef = useRef(options?.onExternalChange)

  const save = useCallback(() => {
    if (!storageKey) return
    try {
      const payload = JSON.stringify(sanitizeDraft(data))
      if (payload === prevRef.current) return
      localStorage.setItem(storageKey, payload)
      prevRef.current = payload
      setSavedAt(Date.now())
    } catch { /* silent (quota exceeded, etc.) */ }
  }, [data, storageKey])

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(save, debounceMs)
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [save, debounceMs])

  useEffect(() => {
    if (restoredNotified.current || !storageKey) return
    restoredNotified.current = true
    try {
      if (localStorage.getItem(storageKey)) {
        toast("Brouillon restauré", { description: "Tes saisies précédentes ont été récupérées." })
      }
    } catch { /* silent */ }
  }, [storageKey])

  // Synchronisation multi-onglets (#58) : un autre onglet a écrit le brouillon.
  useEffect(() => {
    externalRef.current = options?.onExternalChange
  }, [options?.onExternalChange])

  useEffect(() => {
    if (!storageKey) return
    const handler = (e: StorageEvent) => {
      if (e.key !== storageKey || e.newValue == null) return
      try { externalRef.current?.(JSON.parse(e.newValue) as T) } catch { /* silent */ }
    }
    window.addEventListener("storage", handler)
    return () => window.removeEventListener("storage", handler)
  }, [storageKey])

  const clear = useCallback(() => {
    try { if (storageKey) localStorage.removeItem(storageKey) } catch { /* silent */ }
    setSavedAt(null)
    prevRef.current = ""
  }, [storageKey])

  return { clear, savedAt }
}
