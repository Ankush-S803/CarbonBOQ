"use client";

import { motion } from "motion/react";

import { formatRupees, tonnes } from "@/lib/format";
import { useMotion } from "@/lib/motion";
import type { ScenarioBreakdown } from "@/lib/types";

/**
 * Baseline, then each applied swap's step, then the scenario total, on one horizontal
 * scale from zero. Steps come from the API and add up to the saving.
 */
export function Waterfall({ breakdown }: { breakdown: ScenarioBreakdown }) {
  const m = useMotion();
  const sc = breakdown.scenario;
  const max = sc.baseline_kgco2e || 1;
  const pct = (kg: number) => `${(kg / max) * 100}%`;
  const rows = [
    {
      key: "base",
      label: "Baseline, no swaps",
      from: 0,
      to: sc.baseline_kgco2e,
      kind: "total" as const,
      cost: null,
    },
    ...breakdown.steps.map((s, i) => {
      const level =
        sc.baseline_kgco2e -
        breakdown.steps.slice(0, i).reduce((a, p) => a + p.saved_kgco2e, 0);
      const row = {
        key: s.code,
        label: s.title,
        from: level - s.saved_kgco2e,
        to: level,
        kind: "step" as const,
        cost: s.cost_delta_inr,
        saved: s.saved_kgco2e,
        lines: s.lines,
      };
      return row;
    }),
    {
      key: "after",
      label: "With these swaps",
      from: 0,
      to: sc.scenario_kgco2e,
      kind: "total" as const,
      cost: sc.cost_delta_inr,
    },
  ];
  const perTonne =
    sc.cost_delta_inr !== null && sc.saved_kgco2e > 0
      ? sc.cost_delta_inr / (sc.saved_kgco2e / 1000)
      : null;

  return (
    <figure data-testid="waterfall">
      <ol className="space-y-1.5">
        {rows.map((r, i) => (
          <li
            key={r.key}
            className="grid grid-cols-[minmax(7rem,14rem)_1fr_auto] items-center gap-3 text-sm"
          >
            <span
              className={r.kind === "total" ? "font-semibold" : "text-ink-2"}
            >
              {r.label}
              {"lines" in r && (
                <span className="block text-xs text-ink-3">
                  {r.lines} lines
                </span>
              )}
            </span>
            <span className="relative h-6 border-l border-ink">
              <motion.span
                className="absolute inset-y-0 block origin-left"
                style={{
                  left: pct(r.from),
                  width: pct(r.to - r.from),
                  background:
                    r.kind === "total" ? "var(--stage-a1a3)" : "var(--saved)",
                  opacity: r.kind === "step" ? 0.9 : 1,
                }}
                initial={m.reduced ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1 }}
                viewport={{ once: true }}
                transition={{
                  ...m.layoutShift,
                  delay: m.reduced ? 0 : i * 0.12,
                }}
              />
            </span>
            <span className="tnum min-w-[8.5rem] text-right">
              {r.kind === "step" ? (
                <span className="text-saved">
                  −{tonnes((r as { saved: number }).saved)} t
                </span>
              ) : (
                <span className="font-semibold">{tonnes(r.to)} t</span>
              )}
              {r.cost !== null && r.cost !== undefined && (
                <span className="block text-xs text-ink-2">
                  {r.cost > 0 ? "+" : ""}
                  {formatRupees(r.cost)}
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
      <figcaption className="mt-3 flex flex-wrap gap-x-6 gap-y-1 border-t border-rule pt-2 text-sm">
        <span>
          Saved{" "}
          <strong className="tnum text-saved">
            {tonnes(sc.saved_kgco2e)} tCO₂e
          </strong>
        </span>
        {sc.cost_delta_inr !== null && (
          <span>
            Supply cost{" "}
            <strong className="tnum">
              {sc.cost_delta_inr > 0 ? "+" : ""}
              {formatRupees(sc.cost_delta_inr)}
            </strong>
          </span>
        )}
        {perTonne !== null && (
          <span>
            <strong className="tnum">{formatRupees(perTonne)}</strong> per tCO₂e
            saved
          </span>
        )}
      </figcaption>
    </figure>
  );
}
