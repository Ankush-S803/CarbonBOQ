"use client";

import { useMemo, useState } from "react";

import { ConfidenceBadge, FactorBadge } from "@/components/Badges";
import { EmptyNote } from "@/components/StateNote";
import { formatQty } from "@/lib/format";
import { ELEMENT_LABELS, UNITS, unitLabel } from "@/lib/labels";
import type { LineItem, MaterialOption } from "@/lib/types";

export type ItemPatch = {
  material_code?: string;
  clear_material?: boolean;
  element?: string;
  quantity?: number;
  unit?: string;
  thickness_m?: number;
};

const EXCLUDE = "__exclude__";

function MaterialSelect({
  item,
  materials,
  onChange,
}: {
  item: LineItem;
  materials: MaterialOption[];
  onChange: (p: ItemPatch) => void;
}) {
  const byCategory = useMemo(() => {
    const groups = new Map<string, MaterialOption[]>();
    for (const m of materials) {
      groups.set(m.category, [...(groups.get(m.category) ?? []), m]);
    }
    return [...groups.entries()];
  }, [materials]);
  const suggested = item.candidates.filter((c) => c.code !== item.material_code);
  return (
    <select
      aria-label={`Material for line ${item.row_ref}`}
      className="field w-full max-w-72"
      value={item.material_code ?? EXCLUDE}
      onChange={(e) =>
        onChange(
          e.target.value === EXCLUDE
            ? { clear_material: true }
            : { material_code: e.target.value },
        )
      }
    >
      <option value={EXCLUDE}>— Not matched / exclude —</option>
      {suggested.length > 0 && (
        <optgroup label="Suggested">
          {suggested.map((c) => (
            <option key={`s-${c.code}`} value={c.code}>
              {c.material} ({(c.score * 100).toFixed(0)}%)
            </option>
          ))}
        </optgroup>
      )}
      {byCategory.map(([cat, ms]) => (
        <optgroup key={cat} label={cat}>
          {ms.map((m) => (
            <option key={m.code} value={m.code}>
              {m.material}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function QuantityCell({ item, onChange }: { item: LineItem; onChange: (p: ItemPatch) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="flex items-center justify-end gap-1">
      <input
        aria-label={`Quantity for line ${item.row_ref}`}
        className="field tnum w-24 text-right"
        inputMode="decimal"
        value={draft ?? formatQty(item.quantity).replace(/,/g, "")}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft === null) return;
          const v = Number(draft);
          setDraft(null);
          if (Number.isFinite(v) && v > 0 && v !== item.quantity) onChange({ quantity: v });
        }}
      />
      <select
        aria-label={`Unit for line ${item.row_ref}`}
        className="field"
        value={item.unit}
        onChange={(e) => onChange({ unit: e.target.value })}
      >
        {!UNITS.includes(item.unit as (typeof UNITS)[number]) && (
          <option value={item.unit}>{item.unit}</option>
        )}
        {UNITS.map((u) => (
          <option key={u} value={u}>
            {unitLabel(u)}
          </option>
        ))}
      </select>
    </div>
  );
}

function ThicknessCell({ item, onChange }: { item: LineItem; onChange: (p: ItemPatch) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (item.unit !== "m2") return <span className="text-ink-3">—</span>;
  const mm = item.thickness_m ? String(Math.round(item.thickness_m * 1000)) : "";
  return (
    <input
      aria-label={`Thickness in mm for line ${item.row_ref}`}
      className="field tnum w-16 text-right"
      inputMode="numeric"
      placeholder="mm"
      value={draft ?? mm}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        if (draft === null) return;
        const v = Number(draft);
        setDraft(null);
        if (Number.isFinite(v) && v > 0) onChange({ thickness_m: v / 1000 });
      }}
    />
  );
}

export function ReviewTable({
  items,
  materials,
  warnings,
  onPatch,
  savingId,
}: {
  items: LineItem[];
  materials: MaterialOption[];
  warnings: string[];
  onPatch: (itemId: number, patch: ItemPatch) => void;
  savingId: number | null;
}) {
  const [onlyReview, setOnlyReview] = useState(false);
  const needsReview = items.filter((i) => i.low_confidence);
  const shown = onlyReview ? needsReview : items;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-2">
          <span className="tnum font-semibold text-ink">{items.length}</span> lines read.{" "}
          {needsReview.length > 0 ? (
            <>
              <span className="tnum font-semibold text-bad">{needsReview.length}</span> need a
              check: no match, a missing grade or thickness, or a unit that cannot be converted.
            </>
          ) : (
            "Every line matched with good confidence. Spot-check the materials anyway."
          )}
        </p>
        <div role="group" aria-label="Filter lines" className="flex gap-1">
          <button
            type="button"
            className={`btn ${!onlyReview ? "bg-paper-3" : ""}`}
            aria-pressed={!onlyReview}
            onClick={() => setOnlyReview(false)}
          >
            All lines
          </button>
          <button
            type="button"
            className={`btn ${onlyReview ? "bg-paper-3" : ""}`}
            aria-pressed={onlyReview}
            onClick={() => setOnlyReview(true)}
          >
            Needs check ({needsReview.length})
          </button>
        </div>
      </div>

      {warnings.length > 0 && (
        <details className="mt-3 border-l-4 border-warn bg-warn-wash px-4 py-2 text-sm">
          <summary className="cursor-pointer font-medium">
            {warnings.length} note{warnings.length > 1 ? "s" : ""} from reading the file
          </summary>
          <ul className="mt-2 list-disc pl-5">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </details>
      )}

      {shown.length === 0 ? (
        <div className="mt-4">
          <EmptyNote title="Nothing needs checking">All lines matched with good confidence.</EmptyNote>
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="ledger" data-testid="review-table">
            <thead>
              <tr>
                <th>Ref</th>
                <th>Description</th>
                <th className="num">Quantity</th>
                <th className="num">Thk</th>
                <th>Element</th>
                <th>Matched material</th>
                <th>Match</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((item) => (
                <tr
                  key={item.id}
                  className={item.low_confidence ? "bg-bad-wash/40" : undefined}
                  aria-busy={savingId === item.id}
                >
                  <td className="tnum text-ink-3">{item.row_ref}</td>
                  <td className="min-w-64 max-w-md">
                    {item.description}
                    {item.match_note && (
                      <p className="mt-0.5 text-xs text-bad">{item.match_note}</p>
                    )}
                  </td>
                  <td>
                    <QuantityCell item={item} onChange={(p) => onPatch(item.id, p)} />
                  </td>
                  <td className="num">
                    <ThicknessCell item={item} onChange={(p) => onPatch(item.id, p)} />
                  </td>
                  <td>
                    <select
                      aria-label={`Element for line ${item.row_ref}`}
                      className="field"
                      value={item.element}
                      onChange={(e) => onPatch(item.id, { element: e.target.value })}
                    >
                      {Object.entries(ELEMENT_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <MaterialSelect
                      item={item}
                      materials={materials}
                      onChange={(p) => onPatch(item.id, p)}
                    />
                    <div className="mt-0.5">
                      <FactorBadge status={item.factor_status} />
                    </div>
                  </td>
                  <td>
                    {item.match_method === "user" ? (
                      <span className="badge text-ink-2">Set by you</span>
                    ) : (
                      <ConfidenceBadge
                        confidence={item.confidence}
                        matched={item.material_code !== null}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
