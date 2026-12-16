import type { LineItem, MaterialOption, ProjectResult } from "@/lib/types";

export function lineItem(overrides: Partial<LineItem> = {}): LineItem {
  return {
    id: 1,
    position: 0,
    row_ref: "1.3",
    section: "SUBSTRUCTURE",
    description: "RCC M25 in footings",
    quantity: 85,
    unit: "m3",
    element: "foundation",
    material_code: "CONC_M25",
    material: "Ready-mix concrete M25, OPC",
    factor_status: "needs_verification",
    confidence: 0.95,
    low_confidence: false,
    match_method: "rule",
    match_note: "",
    candidates: [
      {
        code: "CONC_M25",
        material: "Ready-mix concrete M25, OPC",
        score: 0.95,
      },
      { code: "CONC_M30", material: "Ready-mix concrete M30, OPC", score: 0.6 },
    ],
    thickness_m: null,
    user_edited: false,
    swap_code: null,
    ...overrides,
  };
}

export const MATERIALS: MaterialOption[] = [
  {
    code: "CONC_M25",
    material: "Ready-mix concrete M25, OPC",
    category: "concrete",
    declared_unit: "m3",
    kgco2e_per_unit: 333.39,
    status: "needs_verification",
    source: "Derived",
  },
  {
    code: "CONC_M30",
    material: "Ready-mix concrete M30, OPC",
    category: "concrete",
    declared_unit: "m3",
    kgco2e_per_unit: 360.75,
    status: "needs_verification",
    source: "Derived",
  },
  {
    code: "REBAR_BF",
    material: "Steel reinforcement bar",
    category: "steel",
    declared_unit: "kg",
    kgco2e_per_unit: 1.99,
    status: "cited",
    source: "ICE v3.0",
  },
];

export function result(overrides: Partial<ProjectResult> = {}): ProjectResult {
  const g = (key: string, label: string, total: number) => ({
    key,
    label,
    a1a3: total * 0.9,
    a4: total * 0.03,
    a5: total * 0.07,
    total,
    share: total / 100_000,
  });
  return {
    total_kgco2e: 100_000,
    intensity_kgco2e_m2: null,
    stages: { a1a3: 90_000, a4: 3_000, a5w: 5_000, a5s: 2_000 },
    stage_rows: [],
    by_element: [
      g("structure", "Structure (frame & slabs)", 60_000),
      g("walls", "Walls & partitions", 40_000),
    ],
    by_material: [g("CONC_M25", "Ready-mix concrete M25, OPC", 100_000)],
    items: [],
    coverage: {
      items: 10,
      calculated: 8,
      out_of_scope: 1,
      unmatched: 1,
      errors: 0,
      low_confidence: 1,
      flagged_factor_share: 0.42,
    },
    assumptions: {
      site_energy_method: "percent",
      site_energy_pct: 0.02,
      site_electricity_kwh: 0,
      site_diesel_litres: 0,
      a4_distance_overrides: {},
      a5_waste_overrides: {},
      built_up_area_m2: null,
    },
    site_energy_note: "Site energy (A5) estimated as 2.0% of A1-A3.",
    ...overrides,
  };
}
