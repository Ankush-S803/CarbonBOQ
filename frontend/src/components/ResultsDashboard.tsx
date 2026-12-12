"use client";

import { useState } from "react";

import { FactorBadge } from "@/components/Badges";
import { ElementStageChart } from "@/components/charts/ElementStageChart";
import { MaterialChart } from "@/components/charts/MaterialChart";
import { EmptyNote } from "@/components/StateNote";
import { formatPct, formatQty, tonnes } from "@/lib/format";
import { ELEMENT_LABELS, STAGE_COLORS, unitLabel } from "@/lib/labels";
import type { ItemResult, ProjectResult } from "@/lib/types";

const STATUS_TEXT: Record<ItemResult["status"], string> = {
  ok: "",
  unmatched: "Not matched",
  out_of_scope: "Out of scope",
  error: "Not calculated",
};

export function Headline({ result }: { result: ProjectResult }) {
  const s = result.stages;
  const cells = [
    { label: "A1–A3 Product", value: s.a1a3, color: STAGE_COLORS.a1a3 },
    { label: "A4 Transport", value: s.a4, color: STAGE_COLORS.a4 },
    { label: "A5 Construction", value: s.a5w + s.a5s, color: STAGE_COLORS.a5 },
  ];
  return (
    <div className="grid gap-4 border-y border-ink py-4 sm:grid-cols-[auto_1fr]">
      <div className="pr-8">
        <p className="eyebrow">Embodied carbon, A1–A5</p>
        <p className="font-serif text-5xl leading-none">
          <span className="tnum" data-testid="total-tonnes">
            {tonnes(result.total_kgco2e)}
          </span>
          <span className="ml-2 text-2xl text-ink-2">tCO₂e</span>
        </p>
        {result.intensity_kgco2e_m2 !== null && (
          <p className="mt-1 text-sm text-ink-2">
            <span className="tnum font-semibold text-ink">
              {Math.round(result.intensity_kgco2e_m2).toLocaleString("en-IN")}
            </span>{" "}
            kgCO₂e per m² built-up area
          </p>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-4 self-end">
        {cells.map((c) => (
          <div key={c.label} className="border-l-4 pl-3" style={{ borderColor: c.color }}>
            <dt className="text-xs text-ink-2">{c.label}</dt>
            <dd className="tnum text-xl">
              {tonnes(c.value)} <span className="text-sm text-ink-3">t</span>
            </dd>
            <dd className="tnum text-xs text-ink-3">
              {formatPct(result.total_kgco2e ? c.value / result.total_kgco2e : 0)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function CoverageNote({ result }: { result: ProjectResult }) {
  const c = result.coverage;
  const problems = c.unmatched + c.errors;
  return (
    <div
      className={`border-l-4 px-4 py-2 text-sm ${problems || c.low_confidence ? "border-warn bg-warn-wash" : "border-ok bg-paper-2"}`}
    >
      <p>
        <span className="tnum font-semibold">{c.calculated}</span> of{" "}
        <span className="tnum">{c.items}</span> lines calculated;{" "}
        <span className="tnum">{c.out_of_scope}</span> out of scope (site work, no material)
        {c.unmatched > 0 && (
          <>
            ; <span className="tnum font-semibold text-bad">{c.unmatched}</span> not matched and
            excluded
          </>
        )}
        {c.errors > 0 && (
          <>
            ; <span className="tnum font-semibold text-bad">{c.errors}</span> could not be
            converted
          </>
        )}
        {c.low_confidence > 0 && (
          <>
            ; <span className="tnum font-semibold text-warn">{c.low_confidence}</span> used a
            low-confidence match
          </>
        )}
        .
      </p>
      <p className="mt-1 text-ink-2">
        <span className="tnum font-semibold">{formatPct(c.flagged_factor_share, 0)}</span> of the
        total rests on factors marked “verify” (recalled, derived or regional proxies). Check them
        before a submission.
      </p>
    </div>
  );
}

function StageTable({ result }: { result: ProjectResult }) {
  const s = result.stages;
  const rows = [
    ["A1–A3", "Raw material supply, transport to factory, manufacturing", s.a1a3],
    ["A4", "Transport from factory gate to site", s.a4],
    ["A5", "Construction: material wastage", s.a5w],
    ["A5", "Construction: site energy", s.a5s],
  ] as const;
  return (
    <table className="ledger">
      <thead>
        <tr>
          <th>Stage</th>
          <th>Covers</th>
          <th className="num">tCO₂e</th>
          <th className="num">Share</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([stage, covers, v]) => (
          <tr key={covers}>
            <td className="font-medium">{stage}</td>
            <td>{covers}</td>
            <td className="num">{tonnes(v, 2)}</td>
            <td className="num">{formatPct(result.total_kgco2e ? v / result.total_kgco2e : 0)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td colSpan={2}>Total A1–A5</td>
          <td className="num">{tonnes(result.total_kgco2e, 2)}</td>
          <td className="num">100.0%</td>
        </tr>
      </tfoot>
    </table>
  );
}

function ElementTable({ result }: { result: ProjectResult }) {
  return (
    <table className="ledger">
      <thead>
        <tr>
          <th>Element</th>
          <th className="num">A1–A3</th>
          <th className="num">A4</th>
          <th className="num">A5</th>
          <th className="num">Total t</th>
          <th className="num">Share</th>
        </tr>
      </thead>
      <tbody>
        {result.by_element.map((g) => (
          <tr key={g.key}>
            <td>{g.label}</td>
            <td className="num">{tonnes(g.a1a3)}</td>
            <td className="num">{tonnes(g.a4)}</td>
            <td className="num">{tonnes(g.a5)}</td>
            <td className="num font-semibold">{tonnes(g.total)}</td>
            <td className="num">{formatPct(g.share)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function LineResults({ items }: { items: ItemResult[] }) {
  const [sortByCarbon, setSortByCarbon] = useState(true);
  const rows = sortByCarbon ? [...items].sort((a, b) => b.total - a.total) : items;
  return (
    <div>
      <div className="flex items-center justify-between">
        <h3 className="text-lg">Line by line</h3>
        <button type="button" className="btn" onClick={() => setSortByCarbon((v) => !v)}>
          {sortByCarbon ? "Show in BOQ order" : "Sort by carbon"}
        </button>
      </div>
      <div className="mt-2 overflow-x-auto">
        <table className="ledger" data-testid="line-results">
          <thead>
            <tr>
              <th>Description</th>
              <th>Element</th>
              <th>Material</th>
              <th className="num">Qty</th>
              <th className="num">A1–A3 kg</th>
              <th className="num">A4 kg</th>
              <th className="num">A5 waste kg</th>
              <th className="num">Total kgCO₂e</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.status === "ok" ? undefined : "text-ink-3"}>
                <td className="min-w-56 max-w-sm">
                  {r.description}
                  {r.status !== "ok" && (
                    <span
                      className={`ml-2 badge ${r.status === "out_of_scope" ? "text-ink-3" : "text-bad"}`}
                      title={r.message}
                    >
                      {STATUS_TEXT[r.status]}
                    </span>
                  )}
                </td>
                <td className="whitespace-nowrap">{ELEMENT_LABELS[r.element] ?? r.element}</td>
                <td>
                  {r.material ?? "—"} <FactorBadge status={r.factor_status} />
                </td>
                <td className="num whitespace-nowrap">
                  {formatQty(r.quantity)} {unitLabel(r.unit)}
                </td>
                <td className="num">{Math.round(r.a1a3).toLocaleString("en-IN")}</td>
                <td className="num">{Math.round(r.a4).toLocaleString("en-IN")}</td>
                <td className="num">{Math.round(r.a5w).toLocaleString("en-IN")}</td>
                <td className="num font-semibold">{Math.round(r.total).toLocaleString("en-IN")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-3">
        A5 site energy is a project-level figure and is not in the line totals; it is shared across
        elements pro rata to A1–A3 in the charts.
      </p>
    </div>
  );
}

export function ResultsDashboard({ result }: { result: ProjectResult }) {
  if (result.coverage.calculated === 0) {
    return (
      <EmptyNote title="No line could be calculated">
        Go back to “Check matches” and assign materials, units or thicknesses.
      </EmptyNote>
    );
  }
  return (
    <div className="space-y-8">
      <Headline result={result} />
      <CoverageNote result={result} />
      <section aria-labelledby="by-element">
        <h3 id="by-element" className="text-lg">
          By building element and life-cycle stage
        </h3>
        <div className="mt-3 grid gap-6 xl:grid-cols-[3fr_2fr]">
          <ElementStageChart groups={result.by_element} />
          <ElementTable result={result} />
        </div>
      </section>
      <section aria-labelledby="by-stage" className="grid gap-6 xl:grid-cols-2">
        <div>
          <h3 id="by-stage" className="text-lg">
            By stage (EN 15978)
          </h3>
          <div className="mt-3">
            <StageTable result={result} />
          </div>
        </div>
        <div>
          <h3 className="text-lg">Largest materials</h3>
          <div className="mt-3">
            <MaterialChart groups={result.by_material} />
          </div>
        </div>
      </section>
      <LineResults items={result.items} />
    </div>
  );
}
