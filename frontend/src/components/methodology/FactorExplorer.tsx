"use client";

/** Searchable, filterable, sortable emission-factor table with "how derived" rows. */
import { Fragment, useMemo, useState } from "react";

import { FactorBadge } from "@/components/Badges";
import { toast } from "@/lib/toast";

import {
  citation,
  filterFactors,
  parseDerivation,
  type Factor,
  type FactorQuery,
  type SortKey,
  type StatusFilter,
} from "./factors";

const nf = (n: number, d = 3) =>
  n.toLocaleString("en-IN", { maximumFractionDigits: d });

async function copyCitation(f: Factor) {
  try {
    await navigator.clipboard.writeText(citation(f));
    toast(`Citation for ${f.material} copied`);
  } catch {
    toast("Could not copy. Select the source text instead.", "bad");
  }
}

function SortButton({
  k,
  label,
  q,
  set,
  className = "",
}: {
  k: SortKey;
  label: string;
  q: FactorQuery;
  set: (q: FactorQuery) => void;
  className?: string;
}) {
  const on = q.sort === k;
  return (
    <th
      className={className}
      aria-sort={on ? (q.desc ? "descending" : "ascending") : "none"}
    >
      <button
        type="button"
        onClick={() => set({ ...q, sort: k, desc: on ? !q.desc : false })}
        className="inline-flex items-center gap-1 font-[inherit] text-[inherit] hover:text-ink"
      >
        {label}
        <span aria-hidden className="w-2 text-ink-3">
          {on ? (q.desc ? "▾" : "▴") : ""}
        </span>
      </button>
    </th>
  );
}

function HowDerived({ f }: { f: Factor }) {
  const terms = parseDerivation(f.derivation);
  if (terms.length) {
    const sum = terms.reduce((s, t) => s + t.product, 0);
    return (
      <div>
        <p className="text-ink-2">
          Computed from an assumed mix per m³ × ICE v3.0 constituent factors
          (kgCO₂e/kg):
        </p>
        <table className="mt-2 font-mono text-xs">
          <tbody>
            {terms.map((t) => (
              <tr key={t.code}>
                <td className="pr-3 text-right">{nf(t.kg, 0)} kg</td>
                <td className="pr-3">{t.code}</td>
                <td className="pr-3">× {t.factor}</td>
                <td className="text-right">= {nf(t.product)}</td>
              </tr>
            ))}
            <tr className="border-t border-rule">
              <td colSpan={3} className="pr-3 pt-1 text-right">
                total
              </td>
              <td className="pt-1 text-right font-semibold text-ink">
                {nf(sum, 2)} per {f.declared_unit}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <p className="text-ink-2">
      {f.status === "n/a"
        ? "Not a material: lines matched here are counted as out of scope."
        : `Taken from ${f.source}${f.source_detail ? `, ${f.source_detail}` : ""}${
            f.year ? ` (${f.year}, ${f.region})` : ""
          }. No arithmetic in CarbonBOQ.`}
    </p>
  );
}

export function FactorExplorer({ factors }: { factors: Factor[] }) {
  const [q, setQ] = useState<FactorQuery>({
    q: "",
    category: "all",
    status: "all",
    sort: "material",
    desc: false,
  });
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const categories = useMemo(
    () => [...new Set(factors.map((f) => f.category))].sort(),
    [factors],
  );
  const rows = useMemo(() => filterFactors(factors, q), [factors, q]);

  const toggle = (code: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(code)) n.delete(code);
      else n.add(code);
      return n;
    });

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3 text-sm">
        <label className="flex min-w-56 flex-1 flex-col gap-1">
          <span className="text-ink-2">Search materials and sources</span>
          <input
            type="search"
            className="field"
            value={q.q}
            placeholder="M25, GGBS, ICE, brick"
            onChange={(e) => setQ({ ...q, q: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-ink-2">Category</span>
          <select
            className="field"
            value={q.category}
            onChange={(e) => setQ({ ...q, category: e.target.value })}
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-ink-2">Status</span>
          <select
            className="field"
            value={q.status}
            onChange={(e) =>
              setQ({ ...q, status: e.target.value as StatusFilter })
            }
          >
            <option value="all">Any status</option>
            <option value="cited">Cited</option>
            <option value="needs_verification">Needs verification</option>
          </select>
        </label>
      </div>
      <p className="mt-2 text-sm text-ink-3" aria-live="polite">
        Showing <span className="tnum">{rows.length}</span> of{" "}
        <span className="tnum">{factors.length}</span> materials
      </p>

      <div className="mt-2 overflow-x-auto">
        <table className="ledger" data-testid="factor-table">
          <thead>
            <tr>
              <SortButton k="material" label="Material" q={q} set={setQ} />
              <SortButton
                k="factor"
                label="kgCO₂e"
                q={q}
                set={setQ}
                className="num"
              />
              <th>per</th>
              <th className="hidden md:table-cell">Source</th>
              <SortButton
                k="status"
                label="Status"
                q={q}
                set={setQ}
                className="hidden sm:table-cell"
              />
              <th>
                <span className="sr-only">Details</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => {
              const isOpen = open.has(f.code);
              const detailId = `derived-${f.code}`;
              return (
                <Fragment key={f.code}>
                  <tr data-factor={f.code}>
                    <td className="sm:min-w-48">
                      {f.material}
                      <p className="font-mono text-xs text-ink-3">{f.code}</p>
                      {f.status !== "n/a" && (
                        <span className="mt-1 inline-block sm:hidden">
                          <FactorBadge status={f.status} />
                        </span>
                      )}
                    </td>
                    <td className="num">{nf(f.kgco2e_per_unit)}</td>
                    <td>{f.declared_unit}</td>
                    <td className="hidden min-w-64 text-xs md:table-cell">
                      <span className="font-medium text-ink">{f.source}</span>
                      {f.source_detail && <span>. {f.source_detail}</span>}
                      <span className="text-ink-3">
                        {" "}
                        {[f.year, f.region].filter(Boolean).join(", ")}
                      </span>
                    </td>
                    <td className="hidden sm:table-cell">
                      {f.status === "n/a" ? (
                        <span className="text-xs text-ink-3">n/a</span>
                      ) : (
                        <FactorBadge status={f.status} />
                      )}
                    </td>
                    <td className="whitespace-nowrap text-xs">
                      <button
                        type="button"
                        className="text-ink-2 underline hover:text-ink"
                        aria-expanded={isOpen}
                        aria-controls={detailId}
                        aria-label={`How derived: ${f.material}`}
                        onClick={() => toggle(f.code)}
                      >
                        How derived
                      </button>
                    </td>
                  </tr>
                  {isOpen && (
                    <tr id={detailId} className="bg-paper-2">
                      <td colSpan={6} className="text-sm">
                        <p className="mb-2 text-xs text-ink-2 md:hidden">
                          <span className="font-medium text-ink">
                            {f.source}
                          </span>
                          {f.source_detail && <span>. {f.source_detail}</span>}
                        </p>
                        <HowDerived f={f} />
                        {f.notes && (
                          <p className="mt-2 text-ink-3">{f.notes}</p>
                        )}
                        <button
                          type="button"
                          className="btn mt-3"
                          onClick={() => copyCitation(f)}
                        >
                          Copy citation
                        </button>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="mt-4 text-sm text-ink-2">
            No material matches. Clear the search or choose another category.
          </p>
        )}
      </div>
    </div>
  );
}
