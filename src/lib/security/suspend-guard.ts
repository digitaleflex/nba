/**
 * Garde de suspension de compte (#229).
 *
 * Un SUPER_ADMIN est le dernier recours de l'administration : il ne peut pas
 * être suspendu depuis l'interface de fraude. Même règle côté serveur et UI.
 */
export function canSuspendUser(roleName: string | null | undefined): { allowed: boolean; reason?: string } {
  if (roleName === "SUPER_ADMIN") {
    return { allowed: false, reason: "Un SUPER_ADMIN ne peut pas être suspendu." }
  }
  return { allowed: true }
}
