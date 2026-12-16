import { CountUp } from "@/components/CountUp";
import { StageBar } from "@/components/StageBar";
import type { ProjectResult } from "@/lib/types";

/** The hero's drawing sheet: the live sample total and its stage split, dimensioned. */
export function HeroTotal({ result }: { result: ProjectResult }) {
  const s = result.stages;
  return (
    <div className="drafting-grid relative border border-ink bg-sheet">
      <div className="px-6 pb-6 pt-5 sm:px-8 sm:pb-8">
        <p className="text-sm text-ink-2">Live result for the bundled sample</p>
        <p className="mt-1 font-serif text-lg leading-snug text-ink">
          G+2 RCC-frame residential building, {result.coverage.items} BOQ lines
        </p>
        <p className="mt-6 font-serif text-[clamp(3.4rem,7vw,5.2rem)] font-semibold leading-none tracking-tight">
          <CountUp
            value={result.total_kgco2e / 1000}
            decimals={1}
            testId="total-tonnes"
          />
          <span className="unit">tCO₂e</span>
        </p>
        <p className="mt-1 text-sm text-ink-3">
          embodied carbon, EN 15978 modules A1–A5
        </p>
        <div className="mt-8">
          <StageBar
            label="Embodied carbon by life-cycle stage"
            total={result.total_kgco2e}
            parts={{ a1a3: s.a1a3, a4: s.a4, a5: s.a5w + s.a5s }}
            delay={2}
          />
        </div>
      </div>
      <div className="grid grid-cols-[1fr_auto] border-t border-ink text-xs">
        <p className="px-6 py-2 text-ink-3 sm:px-8">
          Calculated on page load, not stored
        </p>
        <p className="border-l border-ink px-4 py-2 font-mono text-ink-2">
          three_storey_building.xlsx
        </p>
      </div>
    </div>
  );
}
