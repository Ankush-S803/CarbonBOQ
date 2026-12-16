"use client";

import { motion } from "motion/react";

import { useMotion } from "@/lib/motion";

export type Step = "upload" | "review" | "results";

export const STEPS: { key: Step; label: string }[] = [
  { key: "upload", label: "Upload BOQ" },
  { key: "review", label: "Check matches" },
  { key: "results", label: "Results and swaps" },
];

export function StepNav({
  step,
  hasProject,
  onGo,
}: {
  step: Step;
  hasProject: boolean;
  onGo: (s: Step) => void;
}) {
  const m = useMotion();
  const current = STEPS.findIndex((s) => s.key === step);
  return (
    <nav aria-label="Steps" className="mt-4 border-b border-rule">
      <ol className="flex gap-x-5 overflow-x-auto whitespace-nowrap sm:gap-x-7">
        {STEPS.map((s, i) => {
          const enabled = s.key === "upload" || hasProject;
          const active = s.key === step;
          return (
            <li key={s.key} className="relative">
              <button
                type="button"
                disabled={!enabled}
                aria-current={active ? "step" : undefined}
                onClick={() => onGo(s.key)}
                className={`pb-2 text-sm ${
                  active
                    ? "font-semibold text-ink"
                    : "text-ink-2 hover:text-ink disabled:text-ink-3"
                }`}
              >
                <span className="tnum mr-1.5 font-mono text-xs text-ink-3">
                  {i + 1}
                </span>
                {s.label}
                {i < current && <span className="sr-only"> (done)</span>}
              </button>
              {active && (
                <motion.span
                  layoutId="step-underline"
                  transition={m.layoutShift}
                  aria-hidden
                  className="absolute inset-x-0 -bottom-px h-0.5 bg-accent"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
