import Link from "next/link";

import { LogoMark } from "./Logo";

const VERSION = "2.0";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-ink">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div className="max-w-sm">
          <div className="flex items-center gap-2">
            <LogoMark size={22} />
            <span className="font-serif text-lg font-semibold">CarbonBOQ</span>
            <span className="font-mono text-xs text-ink-3">v{VERSION}</span>
          </div>
          <p className="mt-3 text-ink-2">
            Embodied carbon for Indian construction BOQs, modules A1–A5 of EN
            15978. A first estimate for design decisions, not a verified
            whole-building LCA.
          </p>
        </div>
        <nav aria-label="Footer">
          <p className="label">Pages</p>
          <ul className="mt-1">
            <li>
              <Link href="/" className="inline-block py-1.5">
                Overview
              </Link>
            </li>
            <li>
              <Link href="/app" className="inline-block py-1.5">
                Calculator
              </Link>
            </li>
            <li>
              <Link href="/methodology" className="inline-block py-1.5">
                Methodology and factors
              </Link>
            </li>
          </ul>
        </nav>
        <div>
          <p className="label">Code and data</p>
          <ul className="mt-1">
            <li>
              <a
                href="https://github.com/Ankush-S803/CarbonBOQ"
                className="inline-block py-1.5"
              >
                Source on GitHub
              </a>
            </li>
            <li>
              <a
                href="https://github.com/Ankush-S803/CarbonBOQ/blob/main/docs/DATA_TODO.md"
                className="inline-block py-1.5"
              >
                Factors still to verify
              </a>
            </li>
          </ul>
          <p className="mt-4 text-xs text-ink-3">
            Factors carry their source and status. Cost rates are indicative,
            not a published schedule. Check flagged values before any
            submission.
          </p>
        </div>
      </div>
    </footer>
  );
}
