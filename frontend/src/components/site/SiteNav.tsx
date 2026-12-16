"use client";

import { LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { useMotion } from "@/lib/motion";

import { Wordmark } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const LINKS = [
  { href: "/app", label: "Calculator" },
  { href: "/methodology", label: "Methodology" },
];

export function SiteNav() {
  const path = usePathname();
  const m = useMotion();
  // The menu closes on navigation because it is tied to the path it was opened on.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;

  const items = LINKS.map((l) => {
    const active = path === l.href || path.startsWith(`${l.href}/`);
    return (
      <li key={l.href} className="relative">
        <Link
          href={l.href}
          aria-current={active ? "page" : undefined}
          className={`block py-1 no-underline ${active ? "text-ink" : "text-ink-2 hover:text-ink"}`}
        >
          {l.label}
        </Link>
        {active && (
          <motion.span
            layoutId="nav-underline"
            transition={m.layoutShift}
            className="absolute inset-x-0 -bottom-[13px] hidden h-[2px] bg-accent sm:block"
          />
        )}
      </li>
    );
  });

  return (
    <header className="sticky top-0 z-40 border-b border-ink bg-paper/95 backdrop-blur-[2px]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3 sm:px-6">
        <Link href="/" className="no-underline" aria-label="CarbonBOQ home">
          <Wordmark />
        </Link>
        <LayoutGroup>
          <nav
            aria-label="Main"
            className="hidden items-center gap-8 text-sm sm:flex"
          >
            <ul className="flex gap-6">{items}</ul>
            <a
              href="https://github.com/Ankush-S803/CarbonBOQ"
              className="text-ink-2 no-underline hover:text-ink"
            >
              Source
            </a>
            <ThemeToggle />
          </nav>
        </LayoutGroup>
        <div className="flex items-center gap-1 sm:hidden">
          <ThemeToggle />
          <button
            type="button"
            className="btn btn-quiet"
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpenOn(open ? null : path)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>
      {open && (
        <nav
          id="mobile-menu"
          aria-label="Main"
          className="border-t border-rule px-4 pb-4 sm:hidden"
        >
          <ul className="space-y-1 pt-2 text-base">{items}</ul>
          <a
            href="https://github.com/Ankush-S803/CarbonBOQ"
            className="mt-3 inline-block py-1.5 text-ink-2"
          >
            Source on GitHub
          </a>
        </nav>
      )}
    </header>
  );
}
