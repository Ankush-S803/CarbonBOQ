"use client";

import { CountUp } from "@/components/CountUp";
import type { ProjectResult } from "@/lib/types";

/** Sticky bar over the review table: the provisional total updates after every change. */
export function ReviewSummary({
  lines,
  toCheck,
  provisional,
  pending,
  onCalculate,
}: {
  lines: number;
  toCheck: number;
  provisional: ProjectResult | null;
  pending: boolean;
  onCalculate: () => void;
}) {
  const flagged = provisional
    ? Math.round(provisional.coverage.flagged_factor_share * 100)
    : null;
  return (
    <div
      className="sticky top-[57px] z-20 -mx-4 border-b border-ink bg-paper px-4 py-2 sm:mx-0 sm:border sm:px-4"
      data-testid="review-summary"
    >
      <div className="flex items-center justify-between gap-x-6 gap-y-2">
        <dl className="flex min-w-0 flex-wrap items-baseline gap-x-6 gap-y-1">
          <div>
            <dt className="label">Provisional total</dt>
            <dd
              className="font-serif text-2xl leading-tight"
              aria-live="polite"
              aria-busy={pending}
            >
              {provisional ? (
                <>
                  <CountUp
                    value={provisional.total_kgco2e / 1000}
                    decimals={1}
                    testId="provisional-tonnes"
                  />
                  <span className="unit">tCO₂e</span>
                </>
              ) : (
                <span className="text-base text-ink-3">calculating…</span>
              )}
              {pending && provisional && (
                <span className="ml-2 align-middle font-sans text-xs text-ink-3">
                  updating
                </span>
              )}
            </dd>
          </div>
          <div className="hidden sm:block">
            <dt className="label">Lines</dt>
            <dd className="tnum">{lines}</dd>
          </div>
          <div>
            <dt className="label">To check</dt>
            <dd className={`tnum ${toCheck ? "font-semibold text-bad" : ""}`}>
              {toCheck}
            </dd>
          </div>
          {flagged !== null && (
            <div className="hidden md:block">
              <dt className="label">On unverified factors</dt>
              <dd className="tnum">{flagged}% of the total</dd>
            </div>
          )}
        </dl>
        <button
          type="button"
          className="btn btn-primary shrink-0"
          aria-label="Calculate embodied carbon"
          onClick={onCalculate}
        >
          <span className="sm:hidden">Calculate</span>
          <span className="hidden sm:inline">Calculate embodied carbon</span>
        </button>
      </div>
    </div>
  );
}
