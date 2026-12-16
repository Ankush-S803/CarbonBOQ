"use client";

import { type KeyboardEvent, useMemo, useRef, useState } from "react";

import { FactorBadge } from "@/components/Badges";
import { ConfidenceMeter } from "@/components/review/ConfidenceMeter";
import { EXCLUDE, MaterialPicker } from "@/components/review/MaterialPicker";
import { ReviewSummary } from "@/components/review/ReviewSummary";
import { EmptyNote } from "@/components/StateNote";
import { formatQty } from "@/lib/format";
import { ELEMENT_LABELS, UNITS, unitLabel } from "@/lib/labels";
import {
  FILTERS,
  type ReviewFilter,
  countFilters,
  groupSections,
  matchesFilter,
  similarLines,
} from "@/lib/review";
import type { LineItem, MaterialOption, ProjectResult } from "@/lib/types";
import { useMediaQuery } from "@/lib/useMediaQuery";

export type ItemPatch = {
  material_code?: string;
  clear_material?: boolean;
  element?: string;
  quantity?: number;
  unit?: string;
  thickness_m?: number;
};

type Patch = (itemId: number, patch: ItemPatch) => Promise<void> | void;

const FLASH_MS = 1400;

function QuantityCell({
  item,
  onChange,
}: {
  item: LineItem;
  onChange: (p: ItemPatch) => void;
}) {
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
          if (Number.isFinite(v) && v > 0 && v !== item.quantity)
            onChange({ quantity: v });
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

function ThicknessCell({
  item,
  onChange,
}: {
  item: LineItem;
  onChange: (p: ItemPatch) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  if (item.unit !== "m2") return <span className="text-ink-3">n/a</span>;
  const mm = item.thickness_m
    ? String(Math.round(item.thickness_m * 1000))
    : "";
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

function ElementSelect({
  item,
  onChange,
}: {
  item: LineItem;
  onChange: (p: ItemPatch) => void;
}) {
  return (
    <select
      aria-label={`Element for line ${item.row_ref}`}
      className="field"
      value={item.element}
      onChange={(e) => onChange({ element: e.target.value })}
    >
      {Object.entries(ELEMENT_LABELS).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}

function MatchCell({ item }: { item: LineItem }) {
  return item.match_method === "user" ? (
    <span className="badge text-ink-2">Set by you</span>
  ) : (
    <ConfidenceMeter
      confidence={item.confidence}
      matched={item.material_code !== null}
    />
  );
}

interface Bulk {
  sourceId: number;
  code: string;
  material: string;
  ids: number[];
  refs: string[];
}

function BulkPrompt({
  bulk,
  busy,
  onApply,
  onDismiss,
}: {
  bulk: Bulk;
  busy: boolean;
  onApply: () => void;
  onDismiss: () => void;
}) {
  const n = bulk.ids.length;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-l-4 border-accent bg-accent-wash px-3 py-2 text-sm"
      data-testid="bulk-prompt"
    >
      <p className="min-w-0 flex-1">
        {n} similar {n === 1 ? "line" : "lines"} ({bulk.refs.join(", ")}) still{" "}
        {n === 1 ? "has" : "have"} the earlier match.
      </p>
      <span className="flex gap-2">
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={onApply}
        >
          Apply this material to all {n} similar {n === 1 ? "line" : "lines"}
        </button>
        <button
          type="button"
          className="btn btn-quiet"
          disabled={busy}
          onClick={onDismiss}
        >
          Leave them
        </button>
      </span>
    </div>
  );
}

export function ReviewTable({
  items,
  materials,
  warnings,
  onPatch,
  onBulk,
  savingId,
  provisional = null,
  pending = false,
  onCalculate,
  initialFilter = "all",
}: {
  items: LineItem[];
  materials: MaterialOption[];
  warnings: string[];
  onPatch: Patch;
  onBulk?: (ids: number[], patch: ItemPatch) => Promise<void>;
  savingId: number | null;
  provisional?: ProjectResult | null;
  pending?: boolean;
  onCalculate?: () => void;
  initialFilter?: ReviewFilter;
}) {
  const [filter, setFilter] = useState<ReviewFilter>(initialFilter);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [flash, setFlash] = useState<{ ids: number[]; at: number } | null>(
    null,
  );
  const [bulk, setBulk] = useState<Bulk | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [focusId, setFocusId] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const flashSeq = useRef(0);
  const cards = useMediaQuery("(max-width: 1023px)");

  const counts = useMemo(() => countFilters(items), [items]);
  const shown = useMemo(
    () => items.filter((i) => matchesFilter(i, filter)),
    [items, filter],
  );
  const sections = useMemo(() => groupSections(shown), [shown]);
  const totalsById = useMemo(
    () => new Map((provisional?.items ?? []).map((r) => [r.id, r.total])),
    [provisional],
  );
  const visibleIds = sections.flatMap((s) =>
    collapsed.has(s.key) ? [] : s.items.map((i) => i.id),
  );
  const showHeaders = sections.length > 1 || (sections[0]?.key ?? "") !== "";

  function flashRows(ids: number[]) {
    const at = ++flashSeq.current;
    setFlash({ ids, at });
    setTimeout(() => setFlash((f) => (f?.at === at ? null : f)), FLASH_MS);
  }

  async function patch(item: LineItem, p: ItemPatch) {
    await onPatch(item.id, p);
    flashRows([item.id]);
  }

  async function pick(item: LineItem, code: string) {
    const p: ItemPatch =
      code === EXCLUDE ? { clear_material: true } : { material_code: code };
    const similar = code === EXCLUDE ? [] : similarLines(items, item, code);
    await patch(item, p);
    const m = materials.find((x) => x.code === code);
    setBulk(
      similar.length && m && onBulk
        ? {
            sourceId: item.id,
            code,
            material: m.material,
            ids: similar.map((i) => i.id),
            refs: similar.map((i) => i.row_ref),
          }
        : null,
    );
  }

  async function applyBulk() {
    if (!bulk || !onBulk) return;
    setBulkBusy(true);
    try {
      await onBulk(bulk.ids, { material_code: bulk.code });
      flashRows(bulk.ids);
      setBulk(null);
    } finally {
      setBulkBusy(false);
    }
  }

  function focusRow(id: number | undefined) {
    if (id === undefined) return;
    setFocusId(id);
    root.current?.querySelector<HTMLElement>(`[data-line-id="${id}"]`)?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement;
    const typing = t.matches("input, select, textarea, [role=combobox]");
    const row = t.closest<HTMLElement>("[data-line-id]");
    const at = row ? visibleIds.indexOf(Number(row.dataset.lineId)) : -1;
    if (
      (e.key === "n" || e.key === "N") &&
      !typing &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey
    ) {
      const order = items.filter((i) => i.low_confidence).map((i) => i.id);
      if (!order.length) return;
      e.preventDefault();
      if (filter !== "all" && filter !== "check") setFilter("all");
      const cur = row
        ? items.findIndex((i) => i.id === Number(row.dataset.lineId))
        : -1;
      const next =
        items.find((i, idx) => idx > cur && i.low_confidence) ??
        items.find((i) => i.low_confidence);
      if (next) {
        setCollapsed((c) => {
          const s = new Set(c);
          s.delete(next.section.trim());
          return s;
        });
        requestAnimationFrame(() => focusRow(next.id));
      }
      return;
    }
    if (!row || t !== row) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      focusRow(
        visibleIds[
          Math.max(
            0,
            Math.min(
              visibleIds.length - 1,
              at + (e.key === "ArrowDown" ? 1 : -1),
            ),
          )
        ],
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      row.querySelector<HTMLButtonElement>("[data-picker-trigger]")?.click();
    }
  }

  const rovingId =
    focusId !== null && visibleIds.includes(focusId) ? focusId : visibleIds[0];
  const flashing = (id: number) => (flash?.ids.includes(id) ? "row-flash" : "");
  const rowTone = (item: LineItem) =>
    item.low_confidence ? "bg-bad-wash/40" : "";

  function toggleSection(key: string) {
    setCollapsed((c) => {
      const s = new Set(c);
      if (s.has(key)) s.delete(key);
      else s.add(key);
      return s;
    });
  }

  function sectionTonnes(list: LineItem[]): string | null {
    if (!provisional) return null;
    const kg = list.reduce((a, i) => a + (totalsById.get(i.id) ?? 0), 0);
    return (kg / 1000).toLocaleString("en-IN", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  }

  const bulkFor = (item: LineItem) =>
    bulk?.sourceId === item.id ? (
      <BulkPrompt
        bulk={bulk}
        busy={bulkBusy}
        onApply={applyBulk}
        onDismiss={() => setBulk(null)}
      />
    ) : null;

  return (
    <div ref={root} onKeyDown={onKeyDown}>
      {onCalculate && (
        <ReviewSummary
          lines={items.length}
          toCheck={counts.check}
          provisional={provisional}
          pending={pending}
          onCalculate={onCalculate}
        />
      )}

      <div className="mt-4 flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-sm text-ink-2">
          <span className="tnum font-semibold text-ink">{items.length}</span>{" "}
          lines read.{" "}
          {counts.check > 0 ? (
            <>
              <span className="tnum font-semibold text-bad">
                {counts.check}
              </span>{" "}
              {counts.check === 1 ? "needs" : "need"} a check: no match, a
              missing grade or thickness, or a unit that cannot be converted.
            </>
          ) : (
            "Every line matched with good confidence. Spot-check the materials anyway."
          )}
        </p>
        <div
          role="group"
          aria-label="Show lines"
          className="flex flex-wrap border border-ink"
          data-testid="review-filters"
        >
          {FILTERS.map((f, i) => (
            <button
              key={f.key}
              type="button"
              title={f.hint}
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`px-3 py-1.5 text-sm ${i ? "border-l border-rule" : ""} ${
                filter === f.key ? "bg-ink text-paper" : "hover:bg-paper-2"
              }`}
            >
              {f.key === "all"
                ? `All lines (${counts.all})`
                : `${f.label} (${counts[f.key]})`}
            </button>
          ))}
        </div>
      </div>

      {warnings.length > 0 && (
        <details className="mt-3 border-l-4 border-warn bg-warn-wash px-4 py-2 text-sm">
          <summary className="cursor-pointer font-medium">
            {warnings.length} note{warnings.length > 1 ? "s" : ""} from reading
            the file
          </summary>
          <ul className="mt-2 list-disc pl-5">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </details>
      )}

      <p className="mt-3 hidden text-xs text-ink-3 lg:block">
        Keys: <kbd>↑</kbd> <kbd>↓</kbd> move between lines, <kbd>Enter</kbd>{" "}
        opens the material list, <kbd>N</kbd> jumps to the next line to check.
      </p>

      {shown.length === 0 ? (
        <div className="mt-4">
          <EmptyNote title="No lines in this view">
            {FILTERS.find((f) => f.key === filter)?.hint}: none in this BOQ.
          </EmptyNote>
        </div>
      ) : cards ? (
        <div className="mt-3 space-y-5" data-testid="review-cards">
          {sections.map((s) => (
            <section key={s.key} aria-label={s.title}>
              {showHeaders && (
                <h3 className="flex items-baseline justify-between border-b border-ink pb-1 text-base">
                  <span>{s.title}</span>
                  <span className="tnum text-xs text-ink-2">
                    {s.items.length} lines
                    {sectionTonnes(s.items) && `, ${sectionTonnes(s.items)} t`}
                  </span>
                </h3>
              )}
              <ul className="divide-y divide-rule">
                {s.items.map((item) => (
                  <li
                    key={item.id}
                    data-line-id={item.id}
                    data-line
                    tabIndex={-1}
                    aria-busy={savingId === item.id}
                    className={`space-y-2 py-3 ${rowTone(item)} ${flashing(item.id)}`}
                  >
                    <p>
                      <span className="mr-2 font-mono text-xs text-ink-3">
                        {item.row_ref}
                      </span>
                      {item.description}
                    </p>
                    {item.match_note && (
                      <p className="text-xs text-bad">{item.match_note}</p>
                    )}
                    <MaterialPicker
                      item={item}
                      materials={materials}
                      onPick={(c) => pick(item, c)}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <FactorBadge status={item.factor_status} />
                      <MatchCell item={item} />
                    </div>
                    <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 text-sm">
                      <span className="label">Quantity</span>
                      <div className="flex justify-start">
                        <QuantityCell
                          item={item}
                          onChange={(p) => patch(item, p)}
                        />
                      </div>
                      {item.unit === "m2" && (
                        <>
                          <span className="label">Thickness</span>
                          <ThicknessCell
                            item={item}
                            onChange={(p) => patch(item, p)}
                          />
                        </>
                      )}
                      <span className="label">Element</span>
                      <ElementSelect
                        item={item}
                        onChange={(p) => patch(item, p)}
                      />
                    </div>
                    {bulkFor(item)}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="ledger" data-testid="review-table">
            <thead>
              <tr>
                <th scope="col">Ref</th>
                <th scope="col">Description</th>
                <th scope="col" className="num">
                  Quantity
                </th>
                <th scope="col" className="num">
                  Thk
                </th>
                <th scope="col">Element</th>
                <th scope="col">Matched material</th>
                <th scope="col">Match</th>
                <th scope="col" className="num">
                  tCO₂e
                </th>
              </tr>
            </thead>
            {sections.map((s) => {
              const open = !collapsed.has(s.key);
              const check = s.items.filter((i) => i.low_confidence).length;
              const t = sectionTonnes(s.items);
              return (
                <tbody key={s.key}>
                  {showHeaders && (
                    <tr data-section className="bg-paper-2">
                      <th scope="colgroup" colSpan={7} className="!py-1.5">
                        <button
                          type="button"
                          aria-expanded={open}
                          onClick={() => toggleSection(s.key)}
                          className="flex items-center gap-2 text-left font-serif text-[0.95rem] font-semibold normal-case text-ink [font-variant-caps:normal]"
                        >
                          <svg
                            aria-hidden
                            viewBox="0 0 6 10"
                            className={`h-2.5 w-1.5 transition-transform ${open ? "rotate-90" : ""}`}
                          >
                            <path
                              d="M1 1l4 4-4 4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                            />
                          </svg>
                          {s.title}
                          <span className="font-sans text-xs font-normal text-ink-2">
                            {s.items.length}{" "}
                            {s.items.length === 1 ? "line" : "lines"}
                            {check > 0 && (
                              <span className="text-bad">
                                , {check} to check
                              </span>
                            )}
                          </span>
                        </button>
                      </th>
                      <td className="num !py-1.5 font-semibold">{t ?? ""}</td>
                    </tr>
                  )}
                  {open &&
                    s.items.flatMap((item) => {
                      const rows = [
                        <tr
                          key={item.id}
                          data-line
                          data-line-id={item.id}
                          tabIndex={item.id === rovingId ? 0 : -1}
                          onFocus={(e) =>
                            e.target === e.currentTarget && setFocusId(item.id)
                          }
                          aria-busy={savingId === item.id}
                          className={`focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${rowTone(item)} ${flashing(item.id)}`}
                        >
                          <td className="tnum font-mono text-xs text-ink-3">
                            {item.row_ref}
                          </td>
                          <td className="min-w-64 max-w-md">
                            {item.description}
                            {item.match_note && (
                              <p className="mt-0.5 text-xs text-bad">
                                {item.match_note}
                              </p>
                            )}
                          </td>
                          <td>
                            <QuantityCell
                              item={item}
                              onChange={(p) => patch(item, p)}
                            />
                          </td>
                          <td className="num">
                            <ThicknessCell
                              item={item}
                              onChange={(p) => patch(item, p)}
                            />
                          </td>
                          <td>
                            <ElementSelect
                              item={item}
                              onChange={(p) => patch(item, p)}
                            />
                          </td>
                          <td>
                            <MaterialPicker
                              item={item}
                              materials={materials}
                              onPick={(c) => pick(item, c)}
                            />
                            <div className="mt-1">
                              <FactorBadge status={item.factor_status} />
                            </div>
                          </td>
                          <td>
                            <MatchCell item={item} />
                          </td>
                          <td className="num text-ink-2">
                            {totalsById.has(item.id)
                              ? (
                                  totalsById.get(item.id)! / 1000
                                ).toLocaleString("en-IN", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })
                              : ""}
                          </td>
                        </tr>,
                      ];
                      const prompt = bulkFor(item);
                      if (prompt)
                        rows.push(
                          <tr key={`${item.id}-bulk`} data-bulk>
                            <td colSpan={8} className="!p-0">
                              {prompt}
                            </td>
                          </tr>,
                        );
                      return rows;
                    })}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
    </div>
  );
}
