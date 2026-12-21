export const SUPPORT_EMAIL =
  (typeof process !== "undefined" &&
    (process.env.NEXT_PUBLIC_SUPPORT_EMAIL || process.env.SUPPORT_EMAIL)) ||
  "support@signauxx.com"

export const APP_URL =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_APP_URL) ||
  "http://localhost:3000"

/** Types de documents acceptés en pièce jointe de messagerie (#57). */
export const MESSAGE_DOCUMENT_MIME = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
] as const

/** Taille maximale d'un document joint à un message (#57). */
export const MESSAGE_DOCUMENT_MAX_SIZE = 20 * 1024 * 1024
