"use client"

import { useRouter } from "next/navigation"
import { authClient } from "@nba/lib/auth-client"
import { useConfirm } from "@nba/components/confirm-dialog"

interface UseLogoutOptions {
  confirm?: boolean
  redirectTo?: string
}

export function useLogout(options: UseLogoutOptions = {}) {
  const router = useRouter()
  const { confirm: shouldConfirm = true, redirectTo = "/login" } = options
  const { confirm, node } = useConfirm()

  async function doLogout() {
    await authClient.signOut()
    try {
      const keys: string[] = []
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i)
        if (k?.startsWith("nba_draft_")) keys.push(k)
      }
      keys.forEach((k) => localStorage.removeItem(k))
    } catch { /* silent */ }
    router.push(redirectTo)
    router.refresh()
  }

  async function logout() {
    if (!shouldConfirm) {
      await doLogout()
      return
    }
    confirm({
      title: "Se déconnecter ?",
      description: "Tu devras te reconnecter pour accéder à ton compte.",
      confirmLabel: "Se déconnecter",
      onConfirm: () => void doLogout(),
    })
  }

  return { logout, node }
}
