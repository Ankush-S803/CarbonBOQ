"use client";

import { motion } from "motion/react";

import { formatPct, tonnes } from "@/lib/format";
import { useMotion } from "@/lib/motion";

export interface StageParts {
  a1a3: number;
  a4: number;
  a5: number;
}

const PARTS = [
  { key: "a1a3", label: "A1–A3", name: "Product", color: "var(--stage-a1a3)" },
  { key: "a4", label: "A4", name: "Transport", color: "var(--stage-a4)" },
  { key: "a5", label: "A5", name: "Construction", color: "var(--stage-a5)" },
] as const;

/**
 * One stacked bar for the three EN 15978 stages, set out like a dimensioned drawing:
 * a dimension line over the full length, extension ticks at each stage boundary, and
 * the figures below. `scale` lets two bars share one axis (the larger total).
 */
export function StageBar({
  parts,
  total,
  scale = total,
  dimension = true,
  height = 22,
  delay = 0,
  label,
}: {
  parts: StageParts;
  total: number;
  scale?: number;
  dimension?: boolean;
  height?: number;
  delay?: number;
  label: string;
}) {
  const m = useMotion();
  const width = scale > 0 ? (total / scale) * 100 : 0;
  const shares = PARTS.map((p) => (total > 0 ? parts[p.key] / total : 0));
  const bounds = PARTS.map((p, i) => ({
    ...p,
    share: shares[i],
    start: shares.slice(0, i).reduce((a, b) => a + b, 0),
  }));

  return (
    <figure aria-label={label}>
      <div className="relative" style={{ width: `${width}%` }}>
        {dimension && (
          <div aria-hidden className="relative mb-2 h-4">
            <span className="absolute inset-x-0 top-2 h-px bg-ink-3" />
            <span className="absolute left-0 top-0.5 h-3 w-px bg-ink-3" />
            <span className="absolute right-0 top-0.5 h-3 w-px bg-ink-3" />
            <span className="absolute left-1/2 top-0 -translate-x-1/2 bg-paper px-2 font-mono text-[0.7rem] leading-4 text-ink-2">
              A1–A5 {tonnes(total)} t
            </span>
          </div>
        )}
        <motion.div
          className="flex origin-left overflow-hidden rounded-[2px]"
          style={{ height }}
          variants={m.drawBar}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.6 }}
          custom={delay}
        >
          {bounds.map((b) => (
            <span
              key={b.key}
              className="h-full border-r-2 border-paper last:border-r-0"
              style={{ width: `${b.share * 100}%`, background: b.color }}
            />
          ))}
        </motion.div>
        {dimension && (
          <div aria-hidden className="relative h-2">
            {bounds.slice(1).map((b) => (
              <span
                key={b.key}
                className="absolute top-0 h-2 w-px bg-ink-3"
                style={{ left: `${b.start * 100}%` }}
              />
            ))}
          </div>
        )}
      </div>
      {dimension && (
        <dl className="mt-2 grid grid-cols-3 gap-3">
          {bounds.map((b) => (
            <div key={b.key}>
              <dt className="flex items-center gap-1.5 text-xs text-ink-2">
                <span
                  aria-hidden
                  className="inline-block h-2.5 w-2.5 rounded-[1px]"
                  style={{ background: b.color }}
                />
                {b.label} {b.name}
              </dt>
              <dd className="tnum font-serif text-lg leading-tight">
                {tonnes(parts[b.key])}
                <span className="unit">t</span>
              </dd>
              <dd className="tnum text-xs text-ink-3">{formatPct(b.share)}</dd>
            </div>
          ))}
        </dl>
      )}
    </figure>
  );
}
