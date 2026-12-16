/** Pure helpers for the review step: filters, sections and "similar line" detection. */
import { confidenceLevel } from "./labels";
import type { LineItem, MaterialOption } from "./types";

export type ReviewFilter = "all" | "check" | "low" | "scope" | "verify";

export const FILTERS: { key: ReviewFilter; label: string; hint: string }[] = [
  { key: "all", label: "All", hint: "Every line read from the BOQ" },
  {
    key: "check",
    label: "Needs check",
    hint: "No match, a missing grade or thickness, or a unit that cannot be converted",
  },
  {
    key: "low",
    label: "Low confidence",
    hint: "Matched, but the matcher was not sure",
  },
  {
    key: "scope",
    label: "Out of scope",
    hint: "Earthwork, labour or temporary works: no permanent material",
  },
  {
    key: "verify",
    label: "Verify factor",
    hint: "Matched to a factor that still needs verification",
  },
];

export const OUT_OF_SCOPE = "OUT_OF_SCOPE";

export function matchesFilter(item: LineItem, filter: ReviewFilter): boolean {
  switch (filter) {
    case "all":
      return true;
    case "check":
      return item.low_confidence;
    case "low":
      return (
        item.material_code !== null &&
        item.match_method !== "user" &&
        confidenceLevel(item.confidence, true) !== "high"
      );
    case "scope":
      return item.material_code === OUT_OF_SCOPE;
    case "verify":
      return item.factor_status === "needs_verification";
  }
}

export function countFilters(items: LineItem[]): Record<ReviewFilter, number> {
  const out = { all: 0, check: 0, low: 0, scope: 0, verify: 0 };
  for (const item of items) {
    for (const f of FILTERS) if (matchesFilter(item, f.key)) out[f.key] += 1;
  }
  return out;
}

export interface Section {
  key: string;
  title: string;
  items: LineItem[];
}

/** Groups lines by BOQ section, in the order the sections first appear. */
export function groupSections(items: LineItem[]): Section[] {
  const map = new Map<string, Section>();
  for (const item of items) {
    const key = item.section.trim();
    let s = map.get(key);
    if (!s) {
      s = {
        key,
        title: key ? sectionTitle(key) : "Lines without a section",
        items: [],
      };
      map.set(key, s);
    }
    s.items.push(item);
  }
  return [...map.values()];
}

/** "SUBSTRUCTURE" -> "Substructure"; mixed-case titles are left as written. */
export function sectionTitle(raw: string): string {
  if (raw !== raw.toUpperCase()) return raw;
  const lower = raw.toLowerCase();
  return lower[0].toUpperCase() + lower.slice(1);
}

const STOP = new Set([
  "with",
  "including",
  "complete",
  "work",
  "works",
  "and",
  "the",
  "for",
  "from",
  "all",
]);

function words(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 3 && !STOP.has(w)),
  );
}

/**
 * Lines that would most likely take the same material as `before` (the edited line as it
 * was): lines the matcher gave the same material, or, for an unmatched line, unmatched
 * lines in the same unit that share at least two words. Lines the user already set, and
 * lines that already have the new material, are left alone.
 */
export function similarLines(
  items: LineItem[],
  before: LineItem,
  newCode: string,
): LineItem[] {
  const own = words(before.description);
  return items.filter((i) => {
    if (
      i.id === before.id ||
      i.match_method === "user" ||
      i.material_code === newCode
    )
      return false;
    if (before.material_code !== null)
      return i.material_code === before.material_code;
    if (i.material_code !== null || i.unit !== before.unit) return false;
    let shared = 0;
    for (const w of words(i.description)) if (own.has(w)) shared += 1;
    return shared >= 2;
  });
}

export function categoryLabel(category: string): string {
  return category ? category[0].toUpperCase() + category.slice(1) : "Other";
}

/** Splits a search into words; every word must appear in the material, code or category. */
export function searchMaterials(
  materials: MaterialOption[],
  query: string,
): MaterialOption[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return materials;
  return materials.filter((m) => {
    const hay = `${m.material} ${m.code} ${m.category}`.toLowerCase();
    return terms.every((t) => hay.includes(t));
  });
}
