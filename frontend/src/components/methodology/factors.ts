import type { FactorStatus } from "@/lib/types";

export interface Factor {
  code: string;
  material: string;
  category: string;
  declared_unit: string;
  kgco2e_per_unit: number;
  status: FactorStatus;
  source: string;
  source_detail: string;
  year: number | null;
  region: string;
  notes: string;
  derivation: string;
}

export type SortKey = "material" | "factor" | "status";
export type StatusFilter = "all" | "cited" | "needs_verification";

export interface FactorQuery {
  q: string;
  category: string;
  status: StatusFilter;
  sort: SortKey;
  desc: boolean;
}

const STATUS_ORDER: Record<string, number> = {
  cited: 0,
  needs_verification: 1,
};

export function filterFactors(rows: Factor[], f: FactorQuery): Factor[] {
  const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  const out = rows.filter((r) => {
    if (f.category !== "all" && r.category !== f.category) return false;
    if (f.status !== "all" && r.status !== f.status) return false;
    const hay =
      `${r.material} ${r.code} ${r.source} ${r.category}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  const cmp = (a: Factor, b: Factor) => {
    if (f.sort === "factor") return a.kgco2e_per_unit - b.kgco2e_per_unit;
    if (f.sort === "status")
      return (
        (STATUS_ORDER[a.status] ?? 2) - (STATUS_ORDER[b.status] ?? 2) ||
        a.material.localeCompare(b.material)
      );
    return a.material.localeCompare(b.material);
  };
  out.sort((a, b) => (f.desc ? -cmp(a, b) : cmp(a, b)));
  return out;
}

export interface DerivationTerm {
  kg: number;
  code: string;
  factor: number;
  product: number;
}

/** "350 kg CEM_I x 0.912 + 1900 kg AGG x 0.00747" → terms with their products. */
export function parseDerivation(text: string): DerivationTerm[] {
  if (!text) return [];
  return text
    .split("+")
    .map((t) => t.trim().match(/^([\d.]+)\s*kg\s+(\S+)\s+x\s+([\d.]+)$/))
    .filter((m): m is RegExpMatchArray => m !== null)
    .map((m) => {
      const kg = Number(m[1]);
      const factor = Number(m[3]);
      return { kg, code: m[2], factor, product: kg * factor };
    });
}

export function citation(f: Factor): string {
  const when = [f.year, f.region].filter(Boolean).join(", ");
  const detail = f.source_detail ? `, ${f.source_detail}` : "";
  const status =
    f.status === "cited"
      ? "cited"
      : f.status === "needs_verification"
        ? "needs verification"
        : "n/a";
  return `${f.material}: ${f.kgco2e_per_unit} kgCO2e per ${f.declared_unit} (A1-A3). Source: ${f.source}${detail}${when ? ` (${when})` : ""}. Status in CarbonBOQ: ${status}.`;
}
