import { msg } from "./messages"
import { Resend } from "resend"
import { prisma } from "./db"
import { createCircuitBreaker, withTimeout } from "./circuit-breaker"
import { logger } from "./logger"

const log = logger.child({ module: "email" })
const emailBreaker = createCircuitBreaker("resend", {
  threshold: 5,
  cooldownMs: 60_000,
  onOpen: (name) => {
    import("./security/admin-alert").then(({ sendAdminPanic }) => {
      sendAdminPanic(
        "⚠️ Circuit breaker ouvert : Resend",
        `<h2>Circuit breaker "${name}" ouvert</h2>
<p>L'envoi d'emails est temporairement désactivé après 5 échecs consécutifs.</p>
<p>Le circuit se refermera automatiquement après 60 secondes si l'appel suivant réussit.</p>
<p>Vérifiez le statut de l'API Resend et les logs du worker.</p>`
      )
    })
  },
})
const EMAIL_TIMEOUT_MS = 10_000

function getResend(): Resend {
  const key = process.env.RESEND_API_KEY
  if (!key) {
    throw new Error(msg.email.API_KEY_MISSING)
  }
  return new Resend(key)
}

const FROM = process.env.RESEND_FROM_EMAIL ?? "noreply@signauxx.com"
export const APP_NAME = "SignauxX"
const APP_DOMAIN = (process.env.NEXT_PUBLIC_APP_URL || "https://signauxx.com").replace(/\/+$/, "")

// ── Identité SignauxX / Registre (e-mails) ──
// Palette centralisée : aucune autre couleur en dur ne doit apparaître
// dans les templates. Contrastes vérifiés ≥ 4,5:1 sur fonds clairs
// (papier #F4F1EA, ticket #FFFDF8). Les clients mail ne chargent pas
// les polices web : chaque pile prévoit des replis système.
// Côté dark-mode : fonds clairs explicites + `color-scheme: light`
// pour éviter l'inversion automatique (Apple Mail, Gmail, Outlook).
export const EMAIL_BRAND = {
  paper: "#F4F1EA", // fond page
  night: "#0A1628", // encre nuit (titres, texte bouton)
  ticket: "#FFFDF8", // fond carte
  signal: "#076C42", // vert lisible (liens, accents, succès sur fond clair)
  signalButton: "#2FA968", // fond bouton principal (texte nuit : 6,0:1)
  coral: "#B3312E", // danger / rejet (texte sur ticket : 6,1:1)
  muted: "#4E5866", // texte secondaire (ticket : 7,1:1, papier : 6,4:1)
  amber: "#8A6100", // sévérité moyenne (texte sur ticket : 5,5:1)
  line: "#E3DCCB", // bordures chaudes sur ticket
  dangerBg: "#F9EDEB", // fond encadré rejet
  dangerBorder: "#E3B3AC", // bordure encadré rejet
} as const

export const EMAIL_FONTS = {
  // Titres : affirmation condensée en capitales (voix « Registre »).
  heading: "Archivo,'Arial Narrow',Arial,sans-serif",
  // Texte courant : voix humaine à empattements.
  body: "Georgia,'Times New Roman',serif",
  // Chiffres et codes : preuve alignée.
  mono: "'IBM Plex Mono',Menlo,Consolas,monospace",
} as const

// ── Marque (texte uniquement : aucune image obligatoire) ──

const LOGO_IMG = `<p class="brand-name" style="margin:0;font-size:22px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:2px;text-transform:uppercase;font-family:${EMAIL_FONTS.heading};text-align:center">
Signaux<span style="color:${EMAIL_BRAND.signal}">X</span>
</p>`

// ── Helpers ──

export function getFirstName(name: string): string {
  return name?.split(" ")[0] ?? "Utilisateur"
}

/**
 * Échappe les valeurs contrôlées par l'utilisateur avant injection dans un
 * template HTML d'email. Empêche l'injection de balises (phishing, liens,
 * images) dans les emails envoyés aux admins ou aux membres.
 */
export function escapeHtml(value: string): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/** Supprime les retours à la ligne pour éviter l'injection d'en-têtes email. */
export function sanitizeEmailSubject(value: string, maxLength = 180): string {
  return String(value ?? "").replace(/[\r\n]+/g, " ").slice(0, maxLength)
}

// ── Layout ──

export function layout(body: string): string {
  return `<!DOCTYPE html>
<html lang="fr" style="color-scheme:light">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <meta name="color-scheme" content="light"/>
  <meta name="supported-color-schemes" content="light"/>
  <meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no"/>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
  <style>
    :root{color-scheme:light}
    @media only screen and (max-width:600px){
      body,table,td,p,a,li,blockquote{-webkit-text-size-adjust:100% !important;-ms-text-size-adjust:100% !important}
      .container{width:100% !important;padding:0 12px !important}
      .card{padding:24px 20px !important;border-radius:8px !important}
      .header-pad{padding:24px 12px 16px !important}
      .footer-text{font-size:11px !important}
      .brand-name{font-size:18px !important}
      .brand-tagline{font-size:10px !important}
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:${EMAIL_BRAND.paper};font-family:${EMAIL_FONTS.body}">
  <table width="100%" cellpadding="0" cellspacing="0" bgcolor="${EMAIL_BRAND.paper}" style="background-color:${EMAIL_BRAND.paper}">
    <tr><td align="center" class="header-pad" style="padding:32px 16px">
      <table class="container" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
        <!-- Header -->
        <tr>
          <td style="padding-bottom:8px;text-align:center">
            ${LOGO_IMG}
          </td>
        </tr>
        <tr>
          <td style="padding-bottom:20px;text-align:center">
            <p class="brand-tagline" style="margin:8px 0 0;font-size:11px;color:${EMAIL_BRAND.muted};letter-spacing:1px;text-transform:uppercase;font-family:${EMAIL_FONTS.heading}">Signaux traders premium</p>
          </td>
        </tr>
        <!-- Card -->
        <tr>
          <td class="card" bgcolor="${EMAIL_BRAND.ticket}" style="background-color:${EMAIL_BRAND.ticket};border-radius:8px;padding:40px 32px;border:1px solid ${EMAIL_BRAND.line}">
            ${body}
          </td>
        </tr>
        <!-- Footer -->
        <tr>
          <td style="padding-top:20px;text-align:center">
            <p class="footer-text" style="margin:0;font-size:12px;color:${EMAIL_BRAND.muted};line-height:1.6;font-family:${EMAIL_FONTS.body}">
              ${APP_NAME} &mdash; Signaux traders premium<br/>
              <a href="${APP_DOMAIN}/dashboard/support" style="color:${EMAIL_BRAND.signal};text-decoration:none;font-weight:700;font-size:12px">Nous contacter</a>
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`
}

// ── CTA Button ──

interface ButtonOptions {
  url: string
  text: string
  color?: string
}

export function ctaButton({ url, text }: ButtonOptions): string {
  return `<table cellpadding="0" cellspacing="0" border="0" style="margin:20px 0" width="100%">
    <tr>
      <td align="center" bgcolor="${EMAIL_BRAND.signalButton}" style="background-color:${EMAIL_BRAND.signalButton};border-radius:0;padding:0" width="100%">
        <a href="${url}" target="_blank" style="display:block;padding:16px 32px;min-height:22px;font-size:16px;font-weight:800;color:${EMAIL_BRAND.night};text-decoration:none;border-radius:0;letter-spacing:0.5px;text-align:center;background-color:${EMAIL_BRAND.signalButton};line-height:1.4;word-break:break-word;text-transform:uppercase;font-family:${EMAIL_FONTS.heading}">${text}</a>
      </td>
    </tr>
  </table>`
}

// ── Section title ──

/**
 * Titre de section numéroté « § 01 — Titre » (charte « Le Registre »,
 * pendant email du `SectionTitle` admin). Quand `index` est fourni, un
 * préfixe `§ NN` mono (vert signal, contraste ≥ 4,5:1 sur fond ticket)
 * précède le titre, suivi d'un filet fin. Les clients mail ne supportant
 * pas les dégradés, le filet reste uni (`EMAIL_BRAND.line`).
 */
export function sectionTitle(text: string, index?: number): string {
  const prefix =
    typeof index === "number"
      ? `<span style="font-family:${EMAIL_FONTS.mono};font-weight:700;color:${EMAIL_BRAND.signal}">§ ${String(index).padStart(2, "0")}</span><span style="color:${EMAIL_BRAND.muted}"> — </span>`
      : ""
  return `<h2 style="margin:0 0 8px 0;font-size:13px;font-weight:800;color:${EMAIL_BRAND.night};text-transform:uppercase;letter-spacing:1.5px;font-family:${EMAIL_FONTS.heading}">${prefix}${text}</h2><div style="height:1px;background-color:${EMAIL_BRAND.line};margin:0 0 16px 0"></div>`
}

// ── Onboarding Steps ──

function onboardingSteps(steps: { label: string; done: boolean }[]): string {
  const items = steps.map((s) => {
    const icon = s.done ? "&#10003;" : "&#8226;"
    const color = s.done ? EMAIL_BRAND.signal : EMAIL_BRAND.muted
    const fontWeight = s.done ? "600" : "400"
    return `<tr>
      <td style="padding:8px 0;color:${color};font-size:14px;line-height:1.5;font-weight:${fontWeight}">
        <span style="display:inline-block;width:20px;font-weight:700">${icon}</span>
        ${s.label}
      </td>
    </tr>`
  }).join("")
  return `<table cellpadding="0" cellspacing="0" style="margin:16px 0">${items}</table>`
}

// ── Divider ──

export function divider(): string {
  return `<div style="height:1px;background-color:${EMAIL_BRAND.line};margin:24px 0"></div>`
}

// ══════════════════════════════════════
//  TEMPLATES
// ══════════════════════════════════════

interface TemplateUser {
  name: string
  email: string
}

export function verificationEmail(user: TemplateUser, url: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `Confirmez votre email — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bienvenue, ${prenom} 👋
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre compte a été créé avec succès. Une dernière chose avant de commencer&nbsp;: confirmez votre adresse email.
      </p>

      ${ctaButton({ url, text: "Confirmer mon email" })}

      <p style="margin:0 0 4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">
        Ce lien est valable <strong style="color:${EMAIL_BRAND.night}">24 heures</strong>. Si vous n'avez pas créé de compte, ignorez cet email.
      </p>

      ${divider()}

      ${sectionTitle("Prochaines étapes", 1)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Une fois votre email confirmé, vous pourrez&nbsp;:
      </p>
      ${onboardingSteps([
        { label: "Soumettre vos documents KYC", done: false },
        { label: "Connecter votre compte Broker", done: false },
        { label: "Attendre la validation de notre équipe", done: false },
      ])}
      <p style="margin:12px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted};font-style:italic">
        ⚠️ Toutes les étapes sont obligatoires pour accéder aux signaux.
      </p>
    `),
  }
}

export function welcomeEmail(user: TemplateUser): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `Email confirmé ! Préparez votre accès — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Félicitations, ${prenom} 🎉
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre adresse email est confirmée. Vous êtes maintenant prêt à finaliser votre inscription.
      </p>

      ${divider()}

      ${sectionTitle("Votre checklist onboarding", 1)}
      <p style="margin:0 0 4px 0;font-size:14px;color:${EMAIL_BRAND.muted}">
        Connectez-vous pour compléter ces étapes <strong style="color:${EMAIL_BRAND.night}">dans l'ordre</strong>&nbsp;:
      </p>
      ${onboardingSteps([
        { label: "Email confirmé", done: true },
        { label: "Envoyer vos documents KYC", done: false },
        { label: "Connecter votre compte Broker", done: false },
        { label: "Validation par notre équipe", done: false },
      ])}

      ${ctaButton({ url: `${APP_DOMAIN}/onboarding`, text: "Continuer mon inscription" })}

      <p style="margin:16px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted};line-height:1.5">
        ⏳ Chaque étape est nécessaire avant de recevoir vos premiers signaux. Notre équipe valide manuellement chaque dossier sous 24-48h.
      </p>
    `),
  }
}

export function resetPasswordEmail(user: TemplateUser, url: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `Réinitialisation de votre mot de passe — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Vous avez demandé la réinitialisation de votre mot de passe.
      </p>

      ${ctaButton({ url, text: "Réinitialiser mon mot de passe" })}

      <p style="margin:0 0 4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">
        Ce lien expire dans <strong style="color:${EMAIL_BRAND.night}">1 heure</strong>.
      </p>
      <p style="margin:0;font-size:13px;color:${EMAIL_BRAND.muted}">
        Si vous n'êtes pas à l'origine de cette demande, ignorez cet email. Votre mot de passe reste inchangé.
      </p>
    `),
  }
}

export function onboardingStepEmail(user: TemplateUser, stepLabel: string, nextStepLabel: string | null): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `Étape complétée : ${stepLabel} — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bravo, ${prenom} !
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        L'étape <strong style="color:${EMAIL_BRAND.night}">«&nbsp;${stepLabel}&nbsp;»</strong> a bien été validée.
      </p>

      ${divider()}

      ${sectionTitle(nextStepLabel ? "Prochaine étape" : "En attente de validation", 1)}
      ${nextStepLabel
        ? `<p style="margin:0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
            Rendez-vous maintenant sur <strong style="color:${EMAIL_BRAND.signal}">«&nbsp;${nextStepLabel}&nbsp;»</strong> pour continuer.
          </p>
          ${ctaButton({ url: `${APP_DOMAIN}/onboarding`, text: "Voir mes étapes" })}`
        : `<p style="margin:0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
            Votre dossier est en cours de validation par notre équipe. Vous recevrez un email dès que l'accès vous sera accordé.
          </p>
          <p style="margin:12px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted}">
            Délai estimé : <strong style="color:${EMAIL_BRAND.night}">24 à 48 heures ouvrées</strong>.
          </p>`
      }
    `),
  }
}

export function emailOtp(name: string, code: string): { subject: string; html: string } {
  const prenom = getFirstName(name)
  return {
    subject: `Votre code de vérification — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Voici votre code de vérification à 6 chiffres pour finaliser votre inscription.
      </p>

      <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.line};border-radius:8px;padding:24px;text-align:center;margin:24px 0">
        <span style="font-family:'IBM Plex Mono',Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:${EMAIL_BRAND.signal}">${code}</span>
      </div>

      <p style="margin:0 0 4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">
        Ce code expire dans <strong style="color:${EMAIL_BRAND.night}">15 minutes</strong>.
      </p>
      <p style="margin:0;font-size:13px;color:${EMAIL_BRAND.muted}">
        Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.
      </p>
    `),
  }
}

export function parseSimpleMarkdown(text: string): string {
  if (!text) return ""
  
  let html = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")

  html = html.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
  html = html.replace(/\*(.*?)\*/g, "<em>$1</em>")

  html = html.split("\n").map(line => {
    const trimmed = line.trim()
    if (trimmed.startsWith("- ")) {
      return `<div style="margin:4px 0 4px 16px;color:${EMAIL_BRAND.night}">&bull; ${trimmed.substring(2)}</div>`
    }
    if (trimmed.startsWith("* ")) {
      return `<div style="margin:4px 0 4px 16px;color:${EMAIL_BRAND.night}">&bull; ${trimmed.substring(2)}</div>`
    }
    return line
  }).join("\n")

  html = html.replace(/\n/g, "<br/>")

  return html
}

export function tradingSignalEmail(
  user: TemplateUser,
  content: string,
  imageDataUri?: string | null
): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  // imageDataUri est soit un data URI complet (data:image/png;base64,...)
  // soit une URL /api/files/... (fallback, ne fonctionnera pas depuis un client mail
  // car /api/files requiert l'authentification)
  const imageSrc = imageDataUri?.startsWith("data:") || imageDataUri?.startsWith("http")
    ? imageDataUri
    : null
  const imageHtml = imageSrc
    ? `<div style="margin:24px 0;border-radius:12px;overflow:hidden;border:1px solid ${EMAIL_BRAND.line}">
         <img src="${imageSrc}" alt="Graphique du signal" style="max-width:100%;height:auto;display:block;width:100%"/>
       </div>`
    : ""

  const formattedContent = parseSimpleMarkdown(content)

  return {
    subject: `📈 Nouveau signal disponible — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Nouveau signal de trading 📈
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Bonjour ${prenom}, un nouveau signal vient d'être publié.
      </p>

      ${divider()}

      <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.line};border-radius:12px;padding:24px;margin:24px 0;font-family:Georgia,'Times New Roman',serif;font-size:15px;color:${EMAIL_BRAND.night};line-height:1.6">
        ${formattedContent}
      </div>

      ${imageHtml}

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/signals`, text: "Voir sur mon tableau de bord" })}

      <p style="margin:16px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted};line-height:1.5;font-style:italic">
        ⚠️ Attention : Le trading comporte des risques majeurs de perte de capital. Gérez votre risque de manière responsable.
      </p>
    `),
  }
}

// ══════════════════════════════════════
//  KYC TEMPLATES
// ══════════════════════════════════════

export function kycApprovedEmail(user: TemplateUser): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `✅ Documents KYC approuvés — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Félicitations, ${prenom} 🎉
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Vos documents d'identité ont été vérifiés et <strong style="color:${EMAIL_BRAND.signal}">approuvés</strong> par notre équipe.
      </p>

      ${divider()}

      ${sectionTitle("Prochaine étape", 1)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si ce n'est pas déjà fait, connectez votre compte Broker pour finaliser votre inscription.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/verification`, text: "Vérifier mon Broker" })}

      <p style="margin:16px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Une fois votre Broker validé, vous aurez accès à tous les signaux premium.
      </p>
    `),
  }
}

export function kycRejectedEmail(user: TemplateUser, reason: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `❌ Documents KYC rejetés — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Vos documents d'identité ont été examinés mais <strong style="color:${EMAIL_BRAND.coral}">rejetés</strong>.
      </p>

      ${divider()}

      ${sectionTitle("Motif du rejet", 1)}
      <div style="background-color:${EMAIL_BRAND.dangerBg};border:1px solid ${EMAIL_BRAND.dangerBorder};border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.coral};line-height:1.5">${escapeHtml(reason)}</p>
      </div>

      ${sectionTitle("Que faire ?", 2)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Vous pouvez soumettre de nouveaux documents depuis votre tableau de bord.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/verification`, text: "Ressoumettre mes documents" })}

      <p style="margin:16px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Assurez-vous que vos documents sont lisibles et non expirés.
      </p>
    `),
  }
}

// ══════════════════════════════════════
//  BROKER TEMPLATES
// ══════════════════════════════════════

export function brokerApprovedEmail(user: TemplateUser): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `✅ Compte Broker vérifié — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Tout est prêt, ${prenom} 🚀
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre compte Broker a été vérifié et <strong style="color:${EMAIL_BRAND.signal}">approuvé</strong>.
      </p>

      ${divider()}

      ${sectionTitle("Vous avez accès aux signaux", 1)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Tous les prérequis sont remplis. Vous pouvez maintenant recevoir les signaux premium.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/signals`, text: "Voir mes signaux" })}

      <p style="margin:16px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted};line-height:1.5;font-style:italic">
        ⚠️ Le trading comporte des risques. Gérez votre capital de manière responsable.
      </p>
    `),
  }
}

export function brokerRejectedEmail(user: TemplateUser, reason: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `❌ Vérification Broker rejetée — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre vérification de compte Broker a été examinée mais <strong style="color:${EMAIL_BRAND.coral}">rejetée</strong>.
      </p>

      ${divider()}

      ${sectionTitle("Motif du rejet", 1)}
      <div style="background-color:${EMAIL_BRAND.dangerBg};border:1px solid ${EMAIL_BRAND.dangerBorder};border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.coral};line-height:1.5">${escapeHtml(reason)}</p>
      </div>

      ${sectionTitle("Que faire ?", 2)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Vous pouvez soumettre une nouvelle vérification depuis votre tableau de bord.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/verification`, text: "Ressoumettre ma vérification" })}
    `),
  }
}

// ══════════════════════════════════════
//  ACCESS REQUEST TEMPLATES
// ══════════════════════════════════════

export function accessApprovedEmail(user: TemplateUser, planName: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `🎉 Accès au groupe "${sanitizeEmailSubject(planName)}" accordé — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bienvenue, ${prenom} 🎉
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre demande d'accès au groupe <strong style="color:${EMAIL_BRAND.signal}">« ${escapeHtml(planName)} »</strong> a été <strong style="color:${EMAIL_BRAND.signal}">approuvée</strong>.
      </p>

      ${divider()}

      ${sectionTitle("Votre accès", 1)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Vous recevrez désormais tous les signaux publiés pour ce groupe.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/signals`, text: "Accéder à mes signaux" })}

      <p style="margin:16px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Consultez régulièrement votre tableau de bord pour ne manquer aucun signal.
      </p>
    `),
  }
}

export function accessRejectedEmail(user: TemplateUser, planName: string, reason: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `❌ Demande d'accès refusée — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre demande d'accès au groupe <strong style="color:${EMAIL_BRAND.signal}">« ${escapeHtml(planName)} »</strong> a été <strong style="color:${EMAIL_BRAND.coral}">refusée</strong>.
      </p>

      ${divider()}

      ${sectionTitle("Motif du refus", 1)}
      <div style="background-color:${EMAIL_BRAND.dangerBg};border:1px solid ${EMAIL_BRAND.dangerBorder};border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.coral};line-height:1.5">${escapeHtml(reason)}</p>
      </div>

      ${sectionTitle("Que faire ?", 2)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Vous pouvez contacter notre équipe pour plus d'informations ou soumettre une nouvelle demande.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/subscription`, text: "Voir mes abonnements" })}
    `),
  }
}

export function accessExpiredEmail(user: TemplateUser, planName: string, expiresAt: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `⏳ Votre accès a expiré — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre accès au groupe <strong style="color:${EMAIL_BRAND.signal}">« ${escapeHtml(planName)} »</strong> a expiré le <strong>${escapeHtml(expiresAt)}</strong>.
      </p>

      ${divider()}

      ${sectionTitle("Que faire ?", 1)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Réabonnez-vous pour continuer à recevoir les signaux et conserver l'accès à votre espace.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/subscription`, text: "Se réabonner" })}
    `),
  }
}

export function planChangedEmail(user: TemplateUser, planName: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `📋 Votre plan a été modifié — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        L'administration a modifié votre plan d'accès vers <strong style="color:${EMAIL_BRAND.signal}">« ${escapeHtml(planName)} »</strong>.
      </p>

      ${divider()}

      ${sectionTitle("Une erreur ?", 1)}
      <p style="margin:0 0 16px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si vous pensez qu'il s'agit d'une erreur, vous pouvez contester ce changement en contactant notre équipe support directement depuis votre messagerie privée.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/messages`, text: "Contester ce changement" })}
    `),
  }
}

// ══════════════════════════════════════
//  SECURITY TEMPLATES
// ══════════════════════════════════════

export function passwordChangedEmail(user: TemplateUser): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `🔒 Mot de passe modifié — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre mot de passe a été modifié avec succès.
      </p>

      ${divider()}

      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si vous n'êtes pas à l'origine de cette modification, contactez immédiatement notre support.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/profile`, text: "Gérer mon compte" })}
    `),
  }
}

export function emailChangedEmail(user: TemplateUser, newEmail: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `📧 Adresse email modifiée — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre adresse email a été modifiée. La nouvelle adresse est&nbsp;:
      </p>

      <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.line};border-radius:8px;padding:16px;margin:16px 0;text-align:center">
        <span style="font-size:16px;font-weight:600;color:${EMAIL_BRAND.signal}">${escapeHtml(newEmail)}</span>
      </div>

      ${divider()}

      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si vous n'êtes pas à l'origine de cette modification, contactez immédiatement notre support.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/profile`, text: "Gérer mon compte" })}
    `),
  }
}

// ══════════════════════════════════════
//  SUBMISSION CONFIRMATION TEMPLATES
// ══════════════════════════════════════

export function kycSubmittedEmail(user: TemplateUser): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `📄 Documents KYC reçus — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Merci, ${prenom} ✓
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Nous avons bien reçu vos documents d'identité.
      </p>

      <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.line};border-radius:12px;padding:24px;margin:24px 0">
        <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.6">
          Notre équipe vérifie vos documents. Vous recevrez une notification dès que la vérification sera terminée.
        </p>
        <p style="margin:12px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted}">
          Délai estimé : <strong style="color:${EMAIL_BRAND.night}">24 à 48 heures ouvrées</strong>.
        </p>
      </div>

      ${divider()}

      ${sectionTitle("Prochaine étape", 1)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Pendant ce temps, vous pouvez préparer votre vérification Broker.
      </p>
    `),
  }
}

export function brokerSubmittedEmail(user: TemplateUser): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `🎥 Vérification Broker reçue — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bien joué, ${prenom} !
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Nous avons bien reçu votre vidéo de vérification Broker.
      </p>

      <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.line};border-radius:12px;padding:24px;margin:24px 0">
        <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.6">
          Notre équipe examine votre vérification. Vous serez notifié dès que tout sera validé.
        </p>
        <p style="margin:12px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted}">
          Délai estimé : <strong style="color:${EMAIL_BRAND.night}">24 à 48 heures ouvrées</strong>.
        </p>
      </div>

      ${divider()}

      ${sectionTitle("Plus qu'une étape", 1)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Une fois votre Broker vérifié, vous aurez accès à tous les signaux premium.
      </p>
    `),
  }
}

// ══════════════════════════════════════
//  ACCESS REVOKED & SUSPENSION TEMPLATES
// ══════════════════════════════════════

export function accessRevokedEmail(user: TemplateUser, planName: string, reason: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `⚠️ Accès au groupe révoqué — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre accès au groupe <strong style="color:${EMAIL_BRAND.signal}">« ${escapeHtml(planName)} »</strong> a été <strong style="color:${EMAIL_BRAND.coral}">révoqué</strong>.
      </p>

      ${divider()}

      ${sectionTitle("Motif", 1)}
      <div style="background-color:${EMAIL_BRAND.dangerBg};border:1px solid ${EMAIL_BRAND.dangerBorder};border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.coral};line-height:1.5">${escapeHtml(reason)}</p>
      </div>

      ${sectionTitle("Que faire ?", 2)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Contactez notre équipe support pour plus d'informations.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/support`, text: "Contacter le support" })}
    `),
  }
}

export function accountSuspendedEmail(user: TemplateUser, reason: string): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `🔒 Compte suspendu — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre compte a été <strong style="color:${EMAIL_BRAND.coral}">suspendu</strong>.
      </p>

      ${divider()}

      ${sectionTitle("Motif", 1)}
      <div style="background-color:${EMAIL_BRAND.dangerBg};border:1px solid ${EMAIL_BRAND.dangerBorder};border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.coral};line-height:1.5">${escapeHtml(reason)}</p>
      </div>

      ${sectionTitle("Contester cette décision", 2)}
      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si vous pensez qu'il s'agit d'une erreur, contactez notre équipe support.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/support`, text: "Contacter le support" })}
    `),
  }
}

export function accountReactivatedEmail(user: TemplateUser): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `✅ Compte reactive — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre compte a ete reactive par l'administration. Vous pouvez de nouveau vous connecter.
      </p>
      ${ctaButton({ url: `${APP_DOMAIN}/login`, text: "Se connecter" })}
    `),
  }
}

// ══════════════════════════════════════
//  ACCOUNT DELETION
// ══════════════════════════════════════

export function accountDeletionConfirmationEmail(user: TemplateUser): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `👋 Compte supprimé — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Au revoir, ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Conformément à votre demande, votre compte a été supprimé.
      </p>

      ${divider()}

      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Vos données personnelles ont été anonymisées conformément à notre politique de confidentialité.
      </p>
      <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si vous souhaitez revenir, vous pouvez créer un nouveau compte à tout moment.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}`, text: "Retour à l'accueil" })}
    `),
  }
}

// ══════════════════════════════════════
//  ADMIN NOTIFICATION
// ══════════════════════════════════════

interface TemplateAdmin {
  name: string
}

export function newAccessRequestAdminEmail(
  admin: TemplateAdmin,
  requester: { name: string; email: string },
  planName: string,
): { subject: string; html: string } {
  return {
    subject: `📋 Nouvelle demande d'accès — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${escapeHtml(getFirstName(admin.name))}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Un utilisateur a soumis une nouvelle demande d'accès.
      </p>

      ${divider()}

      ${sectionTitle("Détails de la demande", 1)}
      <table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">
        <tr>
          <td style="padding:8px 0;font-size:13px;color:${EMAIL_BRAND.muted};width:100px">Utilisateur</td>
          <td style="padding:8px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${escapeHtml(requester.name)}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Email</td>
          <td style="padding:8px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(requester.email)}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Groupe</td>
          <td style="padding:8px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${escapeHtml(planName)}</td>
        </tr>
      </table>

      ${ctaButton({ url: `${APP_DOMAIN}/admin?tab=requests`, text: "Voir la demande" })}
    `),
  }
}

// ══════════════════════════════════════
//  DEVICE VERIFICATION
// ══════════════════════════════════════

export function deviceVerificationEmail(name: string, code: string): { subject: string; html: string } {
  const prenom = getFirstName(name)
  return {
    subject: `🔐 Code de vérification appareil — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Un nouvel appareil a été détecté sur votre compte. Utilisez le code ci-dessous pour le vérifier.
      </p>

      <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.line};border-radius:8px;padding:24px;text-align:center;margin:24px 0">
        <span style="font-family:'IBM Plex Mono',Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:${EMAIL_BRAND.signal}">${code}</span>
      </div>

      <p style="margin:0 0 4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">
        Ce code expire dans <strong style="color:${EMAIL_BRAND.night}">10 minutes</strong>.
      </p>
      <p style="margin:0;font-size:13px;color:${EMAIL_BRAND.muted}">
        Si vous n'êtes pas à l'origine de cette connexion, ignorez cet email et sécurisez votre compte.
      </p>
    `),
  }
}

// ══════════════════════════════════════
//  SUPPORT TICKET (email to support team)
// ══════════════════════════════════════

export function supportTicketEmail(
  user: { name: string; email: string },
  subject: string,
  message: string
): { subject: string; html: string } {
  return {
    subject: `[Support SignauxX] ${sanitizeEmailSubject(subject)}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Nouveau ticket support
      </p>

      ${divider()}

      ${sectionTitle("Expéditeur", 1)}
      <table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">
        <tr>
          <td style="padding:8px 0;font-size:13px;color:${EMAIL_BRAND.muted};width:100px">Nom</td>
          <td style="padding:8px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${escapeHtml(user.name)}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Email</td>
          <td style="padding:8px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(user.email)}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Sujet</td>
          <td style="padding:8px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${escapeHtml(subject)}</td>
        </tr>
      </table>

      ${divider()}

      ${sectionTitle("Message", 2)}
      <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.line};border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.night};line-height:1.6;white-space:pre-wrap">${escapeHtml(message)}</p>
      </div>

      ${ctaButton({ url: `${APP_DOMAIN}/admin/support`, text: "Voir dans le dashboard" })}
    `),
  }
}

const SEVERITY_LABEL: Record<string, string> = {
  low: "Mineur",
  medium: "Moyen",
  high: "Critique",
}

export function bugReportEmail(
  user: { name: string; email: string },
  report: {
    title: string
    description: string
    severity?: string
    steps?: string
    context?: Record<string, string | undefined>
  }
): { subject: string; html: string } {
  const contextRows = Object.entries(report.context ?? {})
    .filter(([, v]) => !!v)
    .map(
      ([k, v]) => `
        <tr>
          <td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted};width:140px">${escapeHtml(k)}</td>
          <td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.night}">${escapeHtml(v ?? "")}</td>
        </tr>`
    )
    .join("")

  return {
    subject: `[Bug] ${report.severity ? `(${SEVERITY_LABEL[report.severity]}) ` : ""}${sanitizeEmailSubject(report.title)}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Rapport de bug
      </p>

      ${divider()}

      ${sectionTitle("Expéditeur", 1)}
      <table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">
        <tr>
          <td style="padding:8px 0;font-size:13px;color:${EMAIL_BRAND.muted};width:100px">Nom</td>
          <td style="padding:8px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${escapeHtml(user.name)}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Email</td>
          <td style="padding:8px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(user.email)}</td>
        </tr>
        <tr>
          <td style="padding:8px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Titre</td>
          <td style="padding:8px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${escapeHtml(report.title)}</td>
        </tr>
        ${report.severity ? `<tr><td style="padding:8px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Sévérité</td><td style="padding:8px 0;font-size:14px;color:${EMAIL_BRAND.night}">${SEVERITY_LABEL[report.severity] ?? report.severity}</td></tr>` : ""}
      </table>

      ${divider()}

      ${sectionTitle("Description", 2)}
      <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.line};border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.night};line-height:1.6;white-space:pre-wrap">${escapeHtml(report.description)}</p>
      </div>

      ${report.steps ? `
        ${sectionTitle("Étapes pour reproduire", 3)}
        <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.line};border-radius:8px;padding:16px;margin:16px 0">
          <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.night};line-height:1.6;white-space:pre-wrap">${escapeHtml(report.steps)}</p>
        </div>
      ` : ""}

      ${contextRows ? `
        ${sectionTitle("Contexte technique", 4)}
        <table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">${contextRows}</table>
      ` : ""}

      ${ctaButton({ url: `${APP_DOMAIN}/admin?tab=bugs`, text: "Voir dans le dashboard admin" })}
    `),
  }
}

// ══════════════════════════════════════
//  JOURNAL : RAPPORT HEBDOMADAIRE
// ══════════════════════════════════════

export function weeklyJournalReport(
  user: TemplateUser,
  stats: {
    totalTrades: number
    wins: number
    losses: number
    winRate: number
    totalPnl: number
    bestPair: string
    worstPair: string
    streak: number
  },
): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  const advice = stats.winRate >= 60
    ? "Excellente semaine ! Continue sur cette lancée mais ne deviens pas trop confiant. Garde ta discipline."
    : stats.winRate >= 45
    ? "Semaine correcte. Essaie de réduire tes pertes en attendant les confirmations de signal avant d'entrer."
    : "Semaine difficile. Rappelle-toi : le trading est un marathon, pas un sprint. Limite-toi à 1 ou 2 paires cette semaine."

  return {
    subject: `📊 Ton résumé de la semaine — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:22px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom} 👋
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Voici ton résumé de trading de la semaine.
      </p>

      <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.line};border-radius:12px;padding:20px;margin:16px 0">
        <table cellpadding="0" cellspacing="0" style="width:100%">
          <tr>
            <td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Trades</td>
            <td style="padding:6px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600;text-align:right;font-family:'IBM Plex Mono',Menlo,monospace">${stats.totalTrades}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Gagnés / Perdus</td>
            <td style="padding:6px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600;text-align:right;font-family:'IBM Plex Mono',Menlo,monospace">${stats.wins}W / ${stats.losses}L</td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Win rate</td>
            <td style="padding:6px 0;font-size:14px;font-weight:600;text-align:right;font-family:'IBM Plex Mono',Menlo,monospace;color:${stats.winRate >= 50 ? EMAIL_BRAND.signal : EMAIL_BRAND.coral}">${stats.winRate}%</td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">PnL</td>
            <td style="padding:6px 0;font-size:14px;font-weight:600;text-align:right;font-family:'IBM Plex Mono',Menlo,monospace;color:${stats.totalPnl >= 0 ? EMAIL_BRAND.signal : EMAIL_BRAND.coral}">${stats.totalPnl >= 0 ? "+" : ""}${stats.totalPnl.toFixed(0)}€</td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Meilleure paire</td>
            <td style="padding:6px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600;text-align:right;font-family:'IBM Plex Mono',Menlo,monospace">${stats.bestPair || "—"}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Pire paire</td>
            <td style="padding:6px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600;text-align:right;font-family:'IBM Plex Mono',Menlo,monospace">${stats.worstPair || "—"}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Win streak</td>
            <td style="padding:6px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600;text-align:right;font-family:'IBM Plex Mono',Menlo,monospace">🔥 ${stats.streak}</td>
          </tr>
        </table>
      </div>

      <div style="background-color:${EMAIL_BRAND.paper};border:1px solid ${EMAIL_BRAND.signal};border-radius:8px;padding:16px;margin:16px 0">
        <p style="margin:0;font-size:13px;color:${EMAIL_BRAND.night};line-height:1.5"><strong>💡 Conseil :</strong> ${advice}</p>
      </div>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/journal`, text: "Voir mon journal complet" })}

      <p style="margin:16px 0 0 0;font-size:12px;color:${EMAIL_BRAND.muted}">
        Ce rapport est généré automatiquement chaque lundi. Tu peux consulter tes stats en temps réel dans ton journal de trading.
      </p>
    `),
  }
}

// ══════════════════════════════════════
//  SECURITY ALERT TEMPLATES
// ══════════════════════════════════════

interface DeviceDetails {
  name?: string
  browser?: string
  os?: string
  ipAddress?: string
  location?: string
}

// ══════════════════════════════════════
//  ADMIN ALERT TEMPLATES
// ══════════════════════════════════════

export function securityAlertAdminEmail(
  severity: string,
  eventType: string,
  details: { userId?: string; userEmail?: string; ipAddress?: string; riskScore?: number; description?: string },
): { subject: string; html: string } {
  const color = severity === "CRITICAL" ? EMAIL_BRAND.coral : EMAIL_BRAND.amber
  return {
    subject: `[${severity}] Alerte securite: ${eventType} — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        <span style="color:${color}">●</span> Alerte de securite
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Un evenement <strong style="color:${color}">${severity}</strong> a ete detecte.
      </p>
      ${divider()}
      ${sectionTitle("Evenement", 1)}
      <table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">
        <tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Type</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${eventType}</td></tr>
        <tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Severite</td><td style="padding:4px 0;font-size:14px;color:${color};font-weight:600">${severity}</td></tr>
        ${details.userEmail ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Utilisateur</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${details.userEmail}</td></tr>` : ""}
        ${details.ipAddress ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">IP</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(details.ipAddress)}</td></tr>` : ""}
        ${details.riskScore !== undefined ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Score risque</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${details.riskScore}</td></tr>` : ""}
        ${details.description ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Description</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${details.description}</td></tr>` : ""}
      </table>
      ${ctaButton({ url: `${APP_DOMAIN}/admin?tab=fraud`, text: "Voir dans le dashboard" })}
    `),
  }
}

export function dailySecurityDigestEmail(
  stats: { highEvents: number; failedLogins: number; blockedIps: number; suspendedAccounts: number; newUsers: number; criticalEventTypes: string[] },
): { subject: string; html: string } {
  const alertCount = stats.highEvents + stats.failedLogins
  return {
    subject: `📊 Rapport securite quotidien — ${APP_NAME} (${alertCount} alertes)`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Rapport securite quotidien
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Resume des evenements de securite des dernieres 24h.
      </p>
      ${divider()}
      ${sectionTitle("Statistiques du jour", 1)}
      <table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">
        <tr><td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Evenements HAUT/CRITIQUE</td><td style="padding:6px 0;font-size:14px;color:${EMAIL_BRAND.coral};font-weight:600">${stats.highEvents}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Echecs de connexion</td><td style="padding:6px 0;font-size:14px;color:${EMAIL_BRAND.amber};font-weight:600">${stats.failedLogins}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">IPs bloquees</td><td style="padding:6px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${stats.blockedIps}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Comptes suspendus</td><td style="padding:6px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${stats.suspendedAccounts}</td></tr>
        <tr><td style="padding:6px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Nouveaux inscrits</td><td style="padding:6px 0;font-size:14px;color:${EMAIL_BRAND.signal};font-weight:600">${stats.newUsers}</td></tr>
      </table>
      ${stats.criticalEventTypes.length > 0 ? `
        ${sectionTitle("Types d'evenements critiques", 2)}
        <div style="margin:16px 0">${stats.criticalEventTypes.map(t => `<div style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.coral}">• ${t}</div>`).join("")}</div>
      ` : `<p style="margin:16px 0;font-size:14px;color:${EMAIL_BRAND.signal}">✅ Aucun evenement critique aujourd'hui.</p>`}
      ${ctaButton({ url: `${APP_DOMAIN}/admin?tab=fraud`, text: "Voir le tableau de bord securite" })}
    `),
  }
}

export function newUserRegisteredAdminEmail(
  user: { name: string; email: string },
): { subject: string; html: string } {
  return {
    subject: `👤 Nouvel utilisateur inscrit — ${sanitizeEmailSubject(user.name)} — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Nouvel utilisateur
      </p>
      ${divider()}
      ${sectionTitle("Details", 1)}
      <table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">
        <tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Nom</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${escapeHtml(user.name)}</td></tr>
        <tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Email</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(user.email)}</td></tr>
      </table>
      ${ctaButton({ url: `${APP_DOMAIN}/admin?tab=membres`, text: "Voir les membres" })}
    `),
  }
}

export function sessionRevokedByAdminEmail(user: TemplateUser): { subject: string; html: string } {
  const prenom = getFirstName(user.name)
  return {
    subject: `🔒 Session revoquee — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Bonjour ${prenom}
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Une de vos sessions a ete revoquee par l'administration. Si vous etes toujours actif, vous pouvez vous reconnecter.
      </p>
      ${ctaButton({ url: `${APP_DOMAIN}/login`, text: "Se reconnecter" })}
      <p style="margin:16px 0 0 0;font-size:13px;color:${EMAIL_BRAND.muted}">
        Si vous n'etes pas a l'origine de cette action, contactez le support.
      </p>
    `),
  }
}

export function securityAlertNewDeviceEmail(user: TemplateUser, device: DeviceDetails): { subject: string; html: string } {
  return {
    subject: `🔐 Nouvel appareil connecte — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Nouvel appareil detecte
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Un nouvel appareil s'est connecte a votre compte ${APP_NAME}.
      </p>

      ${divider()}

      ${sectionTitle("Appareil", 1)}
      <table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">
        ${device.name ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted};width:100px">Nom</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(device.name)}</td></tr>` : ""}
        ${device.browser ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Navigateur</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(device.browser)}</td></tr>` : ""}
        ${device.os ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">OS</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(device.os)}</td></tr>` : ""}
        ${device.ipAddress ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">IP</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(device.ipAddress)}</td></tr>` : ""}
        ${device.location ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Localisation</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(device.location)}</td></tr>` : ""}
      </table>

      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si c'etait vous, vous pouvez ignorer cet email. Sinon, securisez votre compte immediatement.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/devices`, text: "Gerer mes appareils" })}
    `),
  }
}

export function securityAlertNewLocationEmail(user: TemplateUser, location: { country?: string; city?: string; ipAddress?: string }): { subject: string; html: string } {
  return {
    subject: `📍 Nouvelle localisation detectee — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Nouvelle localisation de connexion
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Votre compte a ete connecte depuis une nouvelle localisation.
      </p>

      ${divider()}

      ${sectionTitle("Localisation", 1)}
      <table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">
        ${location.country ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted};width:100px">Pays</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(location.country)}</td></tr>` : ""}
        ${location.city ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Ville</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(location.city)}</td></tr>` : ""}
        ${location.ipAddress ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">IP</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(location.ipAddress)}</td></tr>` : ""}
      </table>

      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si vous ne reconnaissez pas cette connexion, contactez notre support.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/profile`, text: "Gerer mon compte" })}
    `),
  }
}

export function securityAlertSuspiciousEmail(user: TemplateUser, details: { riskScore?: number; reason?: string; ipAddress?: string }): { subject: string; html: string } {
  const riskLabel = details.riskScore && details.riskScore > 70 ? "ELEVE" : "MOYEN"
  return {
    subject: `⚠️ Connexion suspecte detectee — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Alerte de securite
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        Une connexion suspecte a ete detectee sur votre compte.
      </p>

      ${divider()}

      ${sectionTitle("Details", 1)}
      <table cellpadding="0" cellspacing="0" style="margin:16px 0;width:100%">
        <tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted};width:100px">Risque</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night};font-weight:600">${riskLabel} (${details.riskScore ?? "N/A"})</td></tr>
        ${details.reason ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">Raison</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(details.reason)}</td></tr>` : ""}
        ${details.ipAddress ? `<tr><td style="padding:4px 0;font-size:13px;color:${EMAIL_BRAND.muted}">IP</td><td style="padding:4px 0;font-size:14px;color:${EMAIL_BRAND.night}">${escapeHtml(details.ipAddress)}</td></tr>` : ""}
      </table>

      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si vous ne reconnaissez pas cette activite, changez votre mot de passe et activez la 2FA.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/profile`, text: "Securiser mon compte" })}
    `),
  }
}

export function twoFactorEnabledEmail(user: TemplateUser): { subject: string; html: string } {
  return {
    subject: `✅ Authentification a deux facteurs activee — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        Securite renforcee
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        L'authentification a deux facteurs (2FA) a ete activee sur votre compte.
      </p>

      ${divider()}

      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Votre compte est desormais mieux protege contre les acces non autorises.
      </p>
      <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si vous n'etes pas a l'origine de cette modification, contactez immediatement notre support.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/profile`, text: "Gerer mon compte" })}
    `),
  }
}

export function twoFactorDisabledEmail(user: TemplateUser): { subject: string; html: string } {
  return {
    subject: `🔓 Authentification a deux facteurs desactivee — ${APP_NAME}`,
    html: layout(`
      <p style="margin:0 0 4px 0;font-size:24px;font-weight:800;color:${EMAIL_BRAND.night};letter-spacing:0.5px;text-transform:uppercase;font-family:Archivo,'Arial Narrow',Arial,sans-serif">
        2FA desactivee
      </p>
      <p style="margin:0 0 24px 0;font-size:15px;color:${EMAIL_BRAND.muted};line-height:1.6">
        L'authentification a deux facteurs (2FA) a ete desactivee sur votre compte.
      </p>

      ${divider()}

      <p style="margin:0 0 8px 0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Votre compte est desormais moins securise. Nous recommandons de reactiver la 2FA.
      </p>
      <p style="margin:0;font-size:14px;color:${EMAIL_BRAND.muted};line-height:1.5">
        Si vous n'etes pas a l'origine de cette modification, contactez immediatement notre support.
      </p>

      ${ctaButton({ url: `${APP_DOMAIN}/dashboard/profile`, text: "Activer la 2FA" })}
    `),
  }
}

// ══════════════════════════════════════
//  SENDER
// ══════════════════════════════════════

export async function sendEmail(
  to: string,
  template: { subject: string; html: string },
): Promise<string | null> {
  // Sprint 1 (#59) : blocage si le destinataire a un emailStatus != OK
  // (BOUNCED, COMPLAINED, SUPPRESSED, INVALID). Les emails non-lies a un user
  // (ex: alerte admin) passent normalement.
  try {
    const blocked = await prisma.user.findFirst({
      where: { email: to.toLowerCase() },
      select: { id: true, emailStatus: true },
    })
    if (blocked && blocked.emailStatus !== "OK") {
      console.warn(
        `[EMAIL] Skip ${to} — emailStatus=${blocked.emailStatus} (Sprint 1 #59)`,
      )
      return null
    }
  } catch {
    // Si la DB est down, on ne bloque pas (fail-open)
  }

  try {
    const resend = getResend()
    const { data, error } = await emailBreaker.execute(() =>
      withTimeout(
        (signal) =>
          resend.emails.send({
            from: FROM,
            to,
            subject: template.subject,
            html: template.html,
          }),
        EMAIL_TIMEOUT_MS,
      ),
    )

    if (error) {
      throw new Error(typeof error === "string" ? error : error.message)
    }

    return data?.id ?? null
    } catch (err) {
      if (err instanceof Error && err.message.includes("RESEND_API_KEY")) {
        if (process.env.NODE_ENV === "development") {
          log.warn({ to, subject: template.subject }, "Dev mode — simulated email send")
          return `dev-${Date.now()}`
        }
      }
      log.error({ err, to, errorCode: "INTEGRATION_ERROR" }, "Failed to send email")
      throw err
    }
}
