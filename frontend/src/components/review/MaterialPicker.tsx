"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { FactorBadge } from "@/components/Badges";
import { unitLabel } from "@/lib/labels";
import { categoryLabel, searchMaterials } from "@/lib/review";
import type { LineItem, MaterialOption } from "@/lib/types";

import { ConfidenceMeter } from "./ConfidenceMeter";

export const EXCLUDE = "__exclude__";

interface Option {
  id: string;
  code: string;
  material: MaterialOption | null;
  score?: number;
}

interface Group {
  label: string;
  options: Option[];
}

function factorText(m: MaterialOption): string {
  return `${m.kgco2e_per_unit.toLocaleString("en-IN", { maximumFractionDigits: 3 })} kgCO₂e/${unitLabel(m.declared_unit)}`;
}

/**
 * Searchable material list for one BOQ line: a button that opens a filter field
 * (ARIA combobox) over a grouped listbox. Suggestions from the matcher come first with
 * their confidence; every option shows its factor and whether that factor is cited.
 */
export function MaterialPicker({
  item,
  materials,
  onPick,
  disabled,
}: {
  item: LineItem;
  materials: MaterialOption[];
  onPick: (code: string) => void;
  disabled?: boolean;
}) {
  const uid = useId();
  const listId = `${uid}-list`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    width: number;
    up: boolean;
    maxH: number;
    sheet: boolean;
  } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const byCode = useMemo(
    () => new Map(materials.map((m) => [m.code, m])),
    [materials],
  );

  const groups = useMemo<Group[]>(() => {
    const out: Group[] = [];
    const q = query.trim();
    const suggested = item.candidates
      .filter((c) => c.code !== item.material_code && byCode.has(c.code))
      .filter(
        (c) => !q || searchMaterials([byCode.get(c.code)!], q).length > 0,
      );
    if (suggested.length) {
      out.push({
        label: "Suggested for this line",
        options: suggested.map((c) => ({
          id: `${uid}-s-${c.code}`,
          code: c.code,
          material: byCode.get(c.code)!,
          score: c.score,
        })),
      });
    }
    const cats = new Map<string, Option[]>();
    for (const m of searchMaterials(materials, q)) {
      const list = cats.get(m.category) ?? [];
      list.push({ id: `${uid}-m-${m.code}`, code: m.code, material: m });
      cats.set(m.category, list);
    }
    for (const [cat, options] of cats)
      out.push({ label: categoryLabel(cat), options });
    if (!q || "not matched exclude".includes(q.toLowerCase())) {
      out.push({
        label: "No material",
        options: [{ id: `${uid}-x`, code: EXCLUDE, material: null }],
      });
    }
    return out;
  }, [byCode, item.candidates, item.material_code, materials, query, uid]);

  const flat = useMemo(() => groups.flatMap((g) => g.options), [groups]);
  const activeOption = flat[Math.min(active, flat.length - 1)];

  function place() {
    const r = trigger.current?.getBoundingClientRect();
    if (!r) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw < 640) {
      // Small screens: a sheet along the bottom edge.
      setPos({
        top: 0,
        left: 0,
        width: vw,
        up: true,
        maxH: Math.round(vh * 0.75),
        sheet: true,
      });
      return;
    }
    const width = Math.min(448, vw - 16);
    const left = Math.max(8, Math.min(r.left, vw - width - 8));
    const below = vh - r.bottom - 12;
    const up = below < 320 && r.top > below;
    setPos({
      top: up ? r.top - 4 : r.bottom + 4,
      left,
      width,
      up,
      maxH: Math.min(416, Math.max(200, up ? r.top - 16 : below)),
      sheet: false,
    });
  }

  function openPicker() {
    if (disabled) return;
    setQuery("");
    setActive(0);
    place();
    setOpen(true);
  }

  function close(refocus = true) {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  }

  function choose(o: Option | undefined) {
    if (!o) return;
    close();
    if (o.code !== (item.material_code ?? EXCLUDE)) onPick(o.code);
  }

  useLayoutEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onScroll = () => place();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !trigger.current?.contains(t))
        close(false);
    };
    window.addEventListener("resize", onScroll);
    window.addEventListener("scroll", onScroll, true);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !activeOption) return;
    document
      .getElementById(activeOption.id)
      ?.scrollIntoView({ block: "nearest" });
  }, [open, activeOption]);

  const current = item.material_code ? byCode.get(item.material_code) : null;
  const currentName = item.material ?? current?.material ?? "Not matched";

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-picker-trigger
        data-code={item.material_code ?? ""}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Material for line ${item.row_ref}: ${currentName}`}
        onClick={() => (open ? close() : openPicker())}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            e.stopPropagation();
            openPicker();
          }
        }}
        className="field flex w-full min-w-56 max-w-80 items-start justify-between gap-2 text-left"
      >
        <span className={item.material_code ? "" : "text-bad"}>
          {currentName}
        </span>
        <svg
          aria-hidden
          viewBox="0 0 10 6"
          className="mt-2 h-1.5 w-2.5 shrink-0 text-ink-3"
        >
          <path
            d="M1 1l4 4 4-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      </button>
      {open &&
        pos &&
        createPortal(
          <>
            {pos.sheet && (
              <div aria-hidden className="fixed inset-0 z-40 bg-ink/40" />
            )}
            <div
              ref={panel}
              role="dialog"
              aria-label={`Choose a material for line ${item.row_ref}`}
              className={`fixed z-50 flex flex-col border-ink bg-sheet ${
                pos.sheet
                  ? "border-t-2"
                  : "border shadow-[0_3px_0_var(--rule-strong)]"
              }`}
              style={{
                left: pos.left,
                width: pos.width,
                maxHeight: pos.maxH,
                ...(pos.sheet
                  ? { bottom: 0 }
                  : pos.up
                    ? { bottom: window.innerHeight - pos.top }
                    : { top: pos.top }),
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.stopPropagation();
                  close();
                }
              }}
            >
              <div className="border-b border-rule p-2">
                <p className="mb-1.5 text-xs text-ink-2">
                  <span className="font-mono text-ink-3">{item.row_ref}</span>{" "}
                  {item.description}
                </p>
                <input
                  ref={input}
                  role="combobox"
                  aria-expanded
                  aria-controls={listId}
                  aria-autocomplete="list"
                  aria-activedescendant={activeOption?.id}
                  aria-label="Search materials"
                  placeholder="Search: M25, GGBS, AAC, steel…"
                  className="field w-full"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setActive((a) => Math.min(a + 1, flat.length - 1));
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setActive((a) => Math.max(a - 1, 0));
                    } else if (e.key === "Home" && e.ctrlKey) {
                      setActive(0);
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      choose(activeOption);
                    } else if (e.key === "Tab") {
                      close(false);
                    }
                  }}
                />
              </div>
              <ul
                id={listId}
                role="listbox"
                aria-label="Materials"
                className="overflow-y-auto py-1"
              >
                {flat.length === 0 && (
                  <li className="px-3 py-3 text-sm text-ink-2">
                    No material matches “{query}”. Try a grade (M25), a product
                    (AAC) or a category.
                  </li>
                )}
                {groups.map((g) => (
                  <li key={g.label} role="presentation">
                    <ul role="group" aria-label={g.label}>
                      <li
                        role="presentation"
                        className="label px-3 pb-0.5 pt-2"
                      >
                        {g.label}
                      </li>
                      {g.options.map((o) => {
                        const isActive = o.id === activeOption?.id;
                        const selected =
                          o.code === (item.material_code ?? EXCLUDE);
                        return (
                          <li
                            key={o.id}
                            id={o.id}
                            role="option"
                            aria-selected={selected}
                            onPointerDown={(e) => e.preventDefault()}
                            onClick={() => choose(o)}
                            onPointerMove={() => setActive(flat.indexOf(o))}
                            className={`cursor-pointer border-l-2 px-3 py-1.5 text-sm ${
                              isActive
                                ? "border-accent bg-paper-2"
                                : "border-transparent"
                            }`}
                          >
                            {o.material ? (
                              <>
                                <span className="flex items-start justify-between gap-3">
                                  <span>
                                    {o.material.material}
                                    {selected && (
                                      <span className="ml-1 text-xs text-ink-3">
                                        (current)
                                      </span>
                                    )}
                                  </span>
                                  {o.score !== undefined && (
                                    <ConfidenceMeter
                                      confidence={o.score}
                                      matched
                                      compact
                                    />
                                  )}
                                </span>
                                <span className="mt-0.5 flex items-center gap-2">
                                  <span className="font-mono text-xs text-ink-2">
                                    {factorText(o.material)}
                                  </span>
                                  <FactorBadge status={o.material.status} />
                                </span>
                              </>
                            ) : (
                              <span>
                                Not matched: leave this line out of the totals
                                {selected && (
                                  <span className="ml-1 text-xs text-ink-3">
                                    (current)
                                  </span>
                                )}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          </>,
          document.body,
        )}
    </>
  );
}
