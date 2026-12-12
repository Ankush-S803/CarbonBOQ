"use client";

import { FactorBadge } from "@/components/Badges";
import { ScenarioChart } from "@/components/charts/ScenarioChart";
import { EmptyNote } from "@/components/StateNote";
import { formatPct, formatRupees, tonnes } from "@/lib/format";
import type { GroupTotal, Scenario, SwapEvaluation } from "@/lib/types";

function CostDelta({ value, status }: { value: number | null; status: string }) {
  if (value === null) return <span className="text-ink-3">no rate</span>;
  const cheaper = value < 0;
  return (
    <span className={cheaper ? "text-ok" : value > 0 ? "text-bad" : undefined}>
      {value > 0 ? "+" : ""}
      {formatRupees(value)}
      {status === "indicative" && <span className="text-ink-3">*</span>}
    </span>
  );
}

export function SwapPanel({
  swaps,
  scenario,
  baselineElements,
  scenarioElements,
  busyCode,
  onToggle,
}: {
  swaps: SwapEvaluation[];
  scenario: Scenario | null;
  baselineElements: GroupTotal[];
  scenarioElements: GroupTotal[];
  busyCode: string | null;
  onToggle: (s: SwapEvaluation, apply: boolean) => void;
}) {
  if (swaps.length === 0) {
    return (
      <EmptyNote title="No swaps apply to this BOQ">
        Swaps exist for OPC concrete (M20–M40), clay brick, concrete block, primary rebar and OPC
        cement. None of those materials appear in the matched lines.
      </EmptyNote>
    );
  }
  const applied = scenario?.applied ?? [];
  return (
    <div className="space-y-6">
      {scenario && applied.length > 0 && (
        <div className="grid gap-4 border-y border-ink py-3 sm:grid-cols-3" data-testid="scenario-summary">
          <div>
            <p className="eyebrow">Baseline</p>
            <p className="tnum text-xl">{tonnes(scenario.baseline_kgco2e)} t</p>
          </div>
          <div>
            <p className="eyebrow">With {applied.length} swap{applied.length > 1 ? "s" : ""}</p>
            <p className="tnum text-xl">
              {tonnes(scenario.scenario_kgco2e)} t{" "}
              <span className="text-base text-ok" data-testid="scenario-saved">
                −{tonnes(scenario.saved_kgco2e)} t ({formatPct(scenario.saved_share)})
              </span>
            </p>
          </div>
          <div>
            <p className="eyebrow">Supply cost change</p>
            <p className="tnum text-xl" data-testid="scenario-cost">
              <CostDelta value={scenario.cost_delta_inr} status="indicative" />
            </p>
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="ledger" data-testid="swap-table">
          <thead>
            <tr>
              <th>Swap</th>
              <th className="num">Lines</th>
              <th className="num">Saves tCO₂e</th>
              <th className="num">Of total</th>
              <th className="num">Cost change</th>
              <th className="num">₹ per t saved</th>
              <th>Apply</th>
            </tr>
          </thead>
          <tbody>
            {swaps.map((s) => {
              const isApplied = s.applied_item_ids.length > 0;
              return (
                <tr key={s.code}>
                  <td className="min-w-64">
                    <p className="font-medium">{s.title}</p>
                    <p className="text-xs text-ink-2">
                      {s.from_material} → {s.to_material} <FactorBadge status={s.factor_status} />
                    </p>
                    <p className="text-xs text-ink-3">{s.caveat}</p>
                    {s.problems.map((p) => (
                      <p key={p} className="text-xs text-bad">
                        {p}
                      </p>
                    ))}
                  </td>
                  <td className="num">{s.item_ids.length}</td>
                  <td className="num font-semibold">{tonnes(s.saved_kgco2e)}</td>
                  <td className="num">{formatPct(s.saved_share)}</td>
                  <td className="num">
                    <CostDelta value={s.cost_delta_inr} status={s.cost_status} />
                  </td>
                  <td className="num">
                    {s.inr_per_tco2e === null ? "—" : formatRupees(s.inr_per_tco2e)}
                  </td>
                  <td>
                    <button
                      type="button"
                      className={`btn ${isApplied ? "btn-primary" : ""}`}
                      aria-pressed={isApplied}
                      disabled={busyCode !== null}
                      onClick={() => onToggle(s, !isApplied)}
                      data-testid={`swap-${s.code}`}
                    >
                      {busyCode === s.code ? "…" : isApplied ? "Applied" : "Apply"}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-3">
        Savings are measured against the baseline, one swap at a time, through the full A1–A5
        calculation. Two swaps for the same material (GGBS or fly ash) replace each other. *Cost
        changes use indicative supply rates, not a published schedule: replace them with CPWD DSR or
        local quotes. A negative cost change means the swap is cheaper.
      </p>
      {applied.length > 0 && (
        <section aria-labelledby="scenario-chart">
          <h3 id="scenario-chart" className="text-lg">
            Baseline and with swaps, by element
          </h3>
          <div className="mt-2">
            <ScenarioChart baseline={baselineElements} scenario={scenarioElements} />
          </div>
        </section>
      )}
    </div>
  );
}
