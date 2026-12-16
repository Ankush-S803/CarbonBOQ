"use client";

import { motion } from "motion/react";

import { formatPct, formatRupees, tonnes } from "@/lib/format";
import { useMotion } from "@/lib/motion";
import type { ProjectResult, SampleShowcase } from "@/lib/types";

const parts = (r: ProjectResult) => ({
  a1a3: r.stages.a1a3,
  a4: r.stages.a4,
  a5: r.stages.a5w + r.stages.a5s,
});

function Bar({
  r,
  scale,
  delay,
}: {
  r: ProjectResult;
  scale: number;
  delay: number;
}) {
  const m = useMotion();
  const p = parts(r);
  const total = r.total_kgco2e;
  return (
    <motion.div
      className="flex h-7 origin-left overflow-hidden rounded-[2px]"
      style={{ width: `${(total / scale) * 100}%` }}
      variants={m.drawBar}
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: 0.5 }}
      custom={delay}
    >
      {(["a1a3", "a4", "a5"] as const).map((k) => (
        <span
          key={k}
          className="h-full border-r-2 border-paper last:border-r-0"
          style={{
            width: `${(p[k] / total) * 100}%`,
            background: `var(--stage-${k})`,
          }}
        />
      ))}
    </motion.div>
  );
}

/** Baseline and the demo scenario on one shared axis; the gap is the saving. */
export function BeforeAfter({ data }: { data: SampleShowcase }) {
  const { baseline, scenario_result: after, scenario, swaps } = data;
  const scale = baseline.total_kgco2e;
  const savedPct = (scenario.saved_kgco2e / scale) * 100;
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
      <div className="space-y-6" data-testid="before-after">
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-sm text-ink-2">As priced in the BOQ</p>
            <p className="tnum font-serif text-xl">
              {tonnes(scenario.baseline_kgco2e)}
              <span className="unit">tCO₂e</span>
            </p>
          </div>
          <div className="mt-1.5">
            <Bar r={baseline} scale={scale} delay={0} />
          </div>
        </div>
        <div>
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-sm text-ink-2">
              With 50% GGBS concrete and AAC blocks
            </p>
            <p className="tnum font-serif text-xl">
              {tonnes(scenario.scenario_kgco2e)}
              <span className="unit">tCO₂e</span>
            </p>
          </div>
          <div className="relative mt-1.5 flex">
            <Bar r={after} scale={scale} delay={1} />
            <span
              className="h-7 border border-dashed border-saved bg-saved-wash"
              style={{ width: `${savedPct}%` }}
              aria-hidden
            />
          </div>
          <p className="mt-1 text-right text-xs text-saved">
            dashed: carbon no longer emitted
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-5 self-start border-t border-ink pt-4">
        <div>
          <dt className="text-sm text-ink-2">Saved</dt>
          <dd
            className="tnum font-serif text-3xl text-saved"
            data-testid="sample-saved"
          >
            −{tonnes(scenario.saved_kgco2e)}
            <span className="unit">t</span>
          </dd>
        </div>
        <div>
          <dt className="text-sm text-ink-2">Of the total</dt>
          <dd className="tnum font-serif text-3xl text-saved">
            −{formatPct(scenario.saved_share)}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-sm text-ink-2">Supply cost change</dt>
          <dd className="tnum font-serif text-3xl" data-testid="sample-cost">
            {scenario.cost_delta_inr === null
              ? "no rate"
              : formatRupees(scenario.cost_delta_inr)}
          </dd>
          <dd className="mt-1 text-xs text-ink-3">
            Indicative supply rates, not a published schedule. Negative means
            cheaper.
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="sr-only">Swaps applied</dt>
          {swaps.map((s) => (
            <dd
              key={s.code}
              className="flex justify-between gap-3 border-t border-rule py-1.5 text-sm"
            >
              <span>{s.title}</span>
              <span className="tnum shrink-0 text-saved">
                −{tonnes(s.saved_kgco2e)} t
              </span>
            </dd>
          ))}
        </div>
      </dl>
    </div>
  );
}
