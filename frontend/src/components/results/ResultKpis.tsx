"use client";

import Link from "next/link";
import { useState } from "react";

import { CountUp } from "@/components/CountUp";
import { StageBar } from "@/components/StageBar";
import { formatPct, tonnes } from "@/lib/format";
import { sampleFor } from "@/lib/samples";
import type { ProjectResult, Scenario } from "@/lib/types";

function AreaForm({
  filename,
  onSave,
}: {
  filename: string;
  onSave: (m2: number) => void;
}) {
  const sample = sampleFor(filename);
  const [draft, setDraft] = useState("");
  const value = Number(draft);
  const ok = Number.isFinite(value) && value > 0;
  return (
    <form
      className="mt-1 space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onSave(value);
      }}
    >
      <p className="text-sm text-ink-2">
        Add the built-up area to see carbon per m².
      </p>
      <div className="flex items-center gap-2">
        <label htmlFor="area-m2" className="sr-only">
          Built-up area in m²
        </label>
        <input
          id="area-m2"
          className="field tnum w-28 text-right"
          inputMode="decimal"
          placeholder="m²"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <span className="text-sm text-ink-2">m²</span>
        <button type="submit" className="btn" disabled={!ok}>
          Save area
        </button>
      </div>
      {sample?.areaM2 && (
        <button
          type="button"
          className="text-xs text-ink-2 underline"
          onClick={() => setDraft(String(sample.areaM2))}
        >
          Use the sample’s stated area, {sample.areaM2} m²
        </button>
      )}
    </form>
  );
}

/** The headline figures: total, intensity, change from baseline and the unverified share. */
export function ResultKpis({
  result,
  scenario,
  projectId,
  filename,
  onSetArea,
}: {
  result: ProjectResult;
  scenario: Scenario | null;
  projectId: string;
  filename: string;
  onSetArea: (m2: number) => void;
}) {
  const s = result.stages;
  const area = result.assumptions.built_up_area_m2;
  const sample = sampleFor(filename);
  const flagged = result.coverage.flagged_factor_share;
  const swapped = scenario && scenario.applied.length > 0;
  return (
    <section aria-labelledby="kpi-h" className="border-y border-ink py-5">
      <h2 id="kpi-h" className="sr-only">
        Headline figures
      </h2>
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)]">
        <div>
          <p className="label">
            Embodied carbon, A1–A5{swapped ? ", with swaps" : ""}
          </p>
          <p className="font-serif text-[clamp(2.8rem,6vw,4.2rem)] leading-none">
            <CountUp
              value={result.total_kgco2e / 1000}
              decimals={1}
              testId="total-tonnes"
            />
            <span className="unit">tCO₂e</span>
          </p>
          <div className="mt-5">
            <StageBar
              parts={{ a1a3: s.a1a3, a4: s.a4, a5: s.a5w + s.a5s }}
              total={result.total_kgco2e}
              label="Embodied carbon by stage"
            />
          </div>
        </div>
        <dl className="grid content-start gap-x-8 gap-y-5 sm:grid-cols-2">
          <div className="border-t border-rule pt-2">
            <dt className="label">Per m² built-up area</dt>
            {result.intensity_kgco2e_m2 !== null && area ? (
              <>
                <dd className="font-serif text-3xl">
                  <CountUp
                    value={result.intensity_kgco2e_m2}
                    testId="intensity"
                  />
                  <span className="unit">kgCO₂e/m²</span>
                </dd>
                <dd className="text-xs text-ink-3">
                  On {area.toLocaleString("en-IN")} m²
                  {sample?.areaM2 === area
                    ? ", the area assumed from the sample's description"
                    : ", as entered"}
                </dd>
              </>
            ) : (
              <dd>
                <AreaForm filename={filename} onSave={onSetArea} />
              </dd>
            )}
          </div>
          <div className="border-t border-rule pt-2">
            <dt className="label">Against the baseline</dt>
            {swapped ? (
              <>
                <dd className="font-serif text-3xl text-saved">
                  −{tonnes(scenario.saved_kgco2e)}
                  <span className="unit">t</span>
                </dd>
                <dd className="text-xs text-ink-3">
                  {formatPct(scenario.saved_share)} below{" "}
                  {tonnes(scenario.baseline_kgco2e)} t with no swaps
                </dd>
              </>
            ) : (
              <dd className="text-sm text-ink-2">
                No swaps applied. This is the baseline; try the swaps below.
              </dd>
            )}
          </div>
          <div className="border-t border-rule pt-2 sm:col-span-2">
            <dt className="label">Rests on factors still to verify</dt>
            <dd className="flex flex-wrap items-baseline gap-x-4">
              <span
                className={`font-serif text-3xl ${flagged > 0.25 ? "text-warn" : ""}`}
              >
                {formatPct(flagged, 0)}
              </span>
              <span className="text-sm text-ink-2">
                of the total uses recalled, derived or proxy factors.{" "}
                {flagged > 0 && (
                  <Link
                    href={`/app?project=${projectId}&step=review&filter=verify`}
                    className="whitespace-nowrap"
                  >
                    Show those lines
                  </Link>
                )}
              </span>
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
