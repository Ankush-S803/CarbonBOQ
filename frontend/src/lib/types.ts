// Mirrors backend/app/schemas.py, engine.py and swap_engine.py.

export type FactorStatus = "cited" | "needs_verification" | "n/a";

export interface Candidate {
  code: string;
  material: string;
  score: number;
}

export interface LineItem {
  id: number;
  position: number;
  row_ref: string;
  section: string;
  description: string;
  quantity: number;
  unit: string;
  element: string;
  material_code: string | null;
  material: string | null;
  factor_status: FactorStatus | null;
  confidence: number;
  low_confidence: boolean;
  match_method: string;
  match_note: string;
  candidates: Candidate[];
  thickness_m: number | null;
  user_edited: boolean;
  swap_code: string | null;
}

export interface Assumptions {
  site_energy_method: "percent" | "metered";
  site_energy_pct: number;
  site_electricity_kwh: number;
  site_diesel_litres: number;
  a4_distance_overrides: Record<string, number>;
  a5_waste_overrides: Record<string, number>;
  built_up_area_m2: number | null;
}

export interface Project {
  id: string;
  name: string;
  filename: string;
  created_at: string;
  parse_warnings: string[];
  assumptions: Assumptions;
  matcher: string;
  items: LineItem[];
}

export interface GroupTotal {
  key: string;
  label: string;
  a1a3: number;
  a4: number;
  a5: number;
  total: number;
  share: number;
}

export interface ItemResult {
  id: number;
  description: string;
  element: string;
  quantity: number;
  unit: string;
  material_code: string | null;
  material: string | null;
  status: "ok" | "unmatched" | "out_of_scope" | "error";
  message: string;
  factor_status: FactorStatus | null;
  declared_quantity: number;
  declared_unit: string | null;
  mass_kg: number;
  a1a3: number;
  a4: number;
  a5w: number;
  total: number;
  a4_distance_km: number;
  a5_waste_rate: number;
}

export interface Coverage {
  items: number;
  calculated: number;
  out_of_scope: number;
  unmatched: number;
  errors: number;
  low_confidence: number;
  flagged_factor_share: number;
}

export interface ProjectResult {
  total_kgco2e: number;
  intensity_kgco2e_m2: number | null;
  stages: { a1a3: number; a4: number; a5w: number; a5s: number };
  stage_rows: GroupTotal[];
  by_element: GroupTotal[];
  by_material: GroupTotal[];
  items: ItemResult[];
  coverage: Coverage;
  assumptions: Assumptions;
  site_energy_note: string;
}

export interface SwapEvaluation {
  code: string;
  title: string;
  caveat: string;
  from_code: string;
  to_code: string;
  from_material: string;
  to_material: string;
  basis: string;
  item_ids: number[];
  applied_item_ids: number[];
  baseline_kgco2e: number;
  swapped_kgco2e: number;
  saved_kgco2e: number;
  saved_share: number;
  cost_before_inr: number | null;
  cost_after_inr: number | null;
  cost_delta_inr: number | null;
  inr_per_tco2e: number | null;
  factor_status: FactorStatus;
  cost_status: "ok" | "indicative" | "missing";
  problems: string[];
}

export interface Scenario {
  baseline_kgco2e: number;
  scenario_kgco2e: number;
  saved_kgco2e: number;
  saved_share: number;
  cost_delta_inr: number | null;
  applied: string[];
  problems: string[];
}

export interface MaterialOption {
  code: string;
  material: string;
  category: string;
  declared_unit: string;
  kgco2e_per_unit: number;
  status: FactorStatus;
  source: string;
}

export interface SampleLine {
  description: string;
  quantity: number;
  unit: string;
  material_code: string | null;
  material: string | null;
  confidence: number;
}

/** GET /api/sample-scenario: read-only sample baseline against the demo swaps. */
export interface SampleShowcase {
  name: string;
  baseline: ProjectResult;
  scenario_result: ProjectResult;
  scenario: Scenario;
  swaps: SwapEvaluation[];
  lines: SampleLine[];
}

/** GET /api/projects/{id}/scenario/steps: each applied swap's step; steps add up. */
export interface ScenarioStep {
  code: string;
  title: string;
  lines: number;
  saved_kgco2e: number;
  cost_delta_inr: number | null;
}

export interface ScenarioBreakdown {
  scenario: Scenario;
  steps: ScenarioStep[];
}

export interface SavedScenario {
  id: number;
  name: string;
  created_at: string;
  swaps: string[];
  lines: number;
  stale_lines: number;
  scenario: Scenario;
}

export interface AIStatus {
  enabled: boolean;
  provider: string;
  model: string;
}

export interface MatchSuggestion {
  item_id: number;
  row_ref: string;
  material_code: string | null;
  material: string | null;
  reason: string;
}

export interface AISummary {
  text: string;
  model: string;
  facts_checked: number;
}
