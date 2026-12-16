export const ELEMENT_LABELS: Record<string, string> = {
  foundation: "Foundation & substructure",
  structure: "Structure (frame & slabs)",
  walls: "Walls & partitions",
  finishes: "Finishes",
  doors_windows: "Doors & windows",
  roofing: "Roofing & waterproofing",
  external: "External works",
  services: "Services (MEP)",
  other: "Other",
};

/**
 * Stage colours: categorical, fixed order. Values live in globals.css so that the dark
 * theme gets its own validated steps; light: #9c4221 / #2b6cb0 / #a8801a on #f5f1e8.
 */
export const STAGE_COLORS = {
  a1a3: "var(--stage-a1a3)",
  a4: "var(--stage-a4)",
  a5: "var(--stage-a5)",
} as const;

/** Reductions only. */
export const SAVED_COLOR = "var(--saved)";

export const STAGE_NAMES = {
  a1a3: "A1–A3 Product",
  a4: "A4 Transport",
  a5: "A5 Construction",
} as const;

/** Slot-1 colour for single-series bars. */
export const SERIES_1 = STAGE_COLORS.a1a3;
export const SERIES_2 = STAGE_COLORS.a4;

export type ConfidenceLevel = "high" | "medium" | "low" | "none";

export function confidenceLevel(
  confidence: number,
  matched: boolean,
): ConfidenceLevel {
  if (!matched) return "none";
  if (confidence >= 0.8) return "high";
  if (confidence >= 0.6) return "medium";
  return "low";
}

export const UNITS = ["m3", "m2", "m", "kg", "t", "nos", "bag", "ls"] as const;

export function unitLabel(unit: string): string {
  return (
    { m3: "m³", m2: "m²", t: "t", nos: "nos", bag: "bags", ls: "LS" }[unit] ??
    unit
  );
}
