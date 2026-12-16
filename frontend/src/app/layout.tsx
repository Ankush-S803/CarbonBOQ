import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import "./globals.css";

import { SiteFooter } from "@/components/site/SiteFooter";
import { Toaster } from "@/components/site/Toaster";
import { SiteNav } from "@/components/site/SiteNav";
import { THEME_SCRIPT } from "@/components/site/ThemeToggle";

// Self-hosted at build time, preloaded, with size-matched fallbacks (no layout shift on swap).
// latin-ext carries the rupee sign.
const serif = Source_Serif_4({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "600"],
  variable: "--font-source-serif",
});
const sans = IBM_Plex_Sans({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-sans",
});
const mono = IBM_Plex_Mono({
  subsets: ["latin", "latin-ext"],
  weight: ["400"],
  variable: "--font-plex-mono",
  preload: false,
});

const DESCRIPTION =
  "Upload an Indian construction BOQ and get embodied carbon (EN 15978 A1–A5) by element and stage, with lower-carbon swaps and their cost in rupees.";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.CARBONBOQ_SITE_URL ?? "https://carbonboq-web.onrender.com",
  ),
  title: {
    default: "CarbonBOQ: embodied carbon from your bill of quantities",
    template: "%s | CarbonBOQ",
  },
  description: DESCRIPTION,
  applicationName: "CarbonBOQ",
  openGraph: {
    type: "website",
    siteName: "CarbonBOQ",
    description: DESCRIPTION,
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image", description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f5f1e8" },
    { media: "(prefers-color-scheme: dark)", color: "#1d1b18" },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en-IN"
      suppressHydrationWarning
      className={`${serif.variable} ${sans.variable} ${mono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:bg-paper focus:px-3 focus:py-1"
        >
          Skip to content
        </a>
        <SiteNav />
        <main id="main" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
          {children}
        </main>
        <SiteFooter />
        <Toaster />
      </body>
    </html>
  );
}
