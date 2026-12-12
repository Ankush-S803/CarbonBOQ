import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource/source-serif-4/400.css";
import "@fontsource/source-serif-4/600.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "CarbonBOQ — embodied carbon from your bill of quantities",
  description:
    "Upload an Indian construction BOQ and get embodied carbon (EN 15978 A1–A5) by element and stage, with lower-carbon swaps and cost change.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:bg-paper focus:px-3 focus:py-1"
        >
          Skip to content
        </a>
        <header className="border-b border-ink">
          <div className="mx-auto flex max-w-7xl flex-wrap items-baseline justify-between gap-x-8 gap-y-2 px-4 py-3 sm:px-6">
            <Link href="/" className="font-serif text-xl font-semibold text-ink no-underline">
              CarbonBOQ
            </Link>
            <nav aria-label="Main" className="flex gap-6 text-sm">
              <Link href="/app" className="text-ink no-underline hover:underline">
                Calculator
              </Link>
              <Link href="/methodology" className="text-ink no-underline hover:underline">
                Methodology
              </Link>
            </nav>
          </div>
        </header>
        <main id="main" className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          {children}
        </main>
        <footer className="mt-12 border-t border-rule">
          <div className="mx-auto max-w-7xl px-4 py-4 text-xs text-ink-3 sm:px-6">
            Embodied carbon per EN 15978 / EN 15804, modules A1–A5. Factors carry their source and
            verification status; see Methodology.
          </div>
        </footer>
      </body>
    </html>
  );
}
