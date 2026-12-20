import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { headers } from "next/headers";
import { Suspense } from "react";
import Script from "next/script";
import { ThemeProvider, ToastProvider, TopLoader, TooltipProvider } from "@nba/design-system";
import { OfflineBanner } from "./components/offline-banner";
import { DeviceFingerprintInit } from "@nba/lib/hooks/use-device-fingerprint";
import "./globals.css";
import { PageTransition } from "@nba/components/page-transition"

function getMetadataBase() {
  try {
    return new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: getMetadataBase(),
  title: {
    default: "NeverBrokeAgain",
    template: "%s | NeverBrokeAgain",
  },
  description: "Plateforme de signaux de trading premium",
  appleWebApp: {
    capable: true,
    title: "NeverBrokeAgain",
    statusBarStyle: "black-translucent",
  },
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: "NeverBrokeAgain",
    description: "Plateforme de signaux de trading premium",
    images: [{ url: "/logo.png", width: 512, height: 512 }],
    type: "website",
    locale: "fr_FR",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0a1628" },
    { media: "(prefers-color-scheme: light)", color: "#f4f1ea" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // CSP avec nonce exige un rendu dynamique : attendre la requête courante
  // pour que Next.js puisse injecter le nonce dans les <script>/<style> inline.
  await connection();

  // Le nonce posé par src/middleware.ts (en-tête x-nonce) doit être transmis
  // aux scripts inline que l'on contrôle nous-mêmes — notamment celui de
  // next-themes (anti-flash), sinon la CSP le bloque.
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang="fr"
      className="h-full antialiased"
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <DeviceFingerprintInit />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
        >
          Aller au contenu principal
        </a>
        <Script
          src="/scripts/chunk-reload.js"
          strategy="afterInteractive"
          nonce={nonce}
        />
        <ThemeProvider nonce={nonce}>
          <OfflineBanner />
          <Suspense fallback={null}>
            <TopLoader />
          </Suspense>
          <TooltipProvider delay={150}>
            <PageTransition>{children}</PageTransition>
          </TooltipProvider>
          <ToastProvider />
        </ThemeProvider>
      </body>
    </html>
  );
}
