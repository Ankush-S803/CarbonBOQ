import type { Metadata, Viewport } from "next";
import "@fontsource/source-serif-4/400.css";
import "@fontsource/source-serif-4/600.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./globals.css";

import { SiteFooter } from "@/components/site/SiteFooter";
import { Toaster } from "@/components/site/Toaster";
import { SiteNav } from "@/components/site/SiteNav";
import { THEME_SCRIPT } from "@/components/site/ThemeToggle";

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
    <html lang="en-IN" suppressHydrationWarning>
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
