export interface SampleSheet {
  file: string;
  title: string;
  kind: string;
  lines: number;
  area: string;
  /** Built-up area stated in samples/README.md, if any. */
  areaM2: number | null;
  format: string;
  note: string;
}

/** Facts about the bundled files (see samples/README.md). */
export const SAMPLES: SampleSheet[] = [
  {
    file: "three_storey_building.xlsx",
    title: "Three-storey building",
    kind: "G+2 RCC frame",
    lines: 32,
    area: "about 900 m²",
    areaM2: 900,
    format: "Excel",
    note: "Title block, section headings, MT/Cum/Sqm units, an LS item",
  },
  {
    file: "messy_boq.xlsx",
    title: "Messy estimate",
    kind: "Row house, revised by hand",
    lines: 12,
    area: "not stated",
    areaM2: null,
    format: "Excel",
    note: "cft/sft units, wrapped rows, subtotals, a typo, a missing grade",
  },
  {
    file: "small_residential.csv",
    title: "Small residence",
    kind: "G+1 house",
    lines: 13,
    area: "about 150 m²",
    areaM2: 150,
    format: "CSV",
    note: "Clean CSV with a header row",
  },
  {
    file: "small_residential.pdf",
    title: "Small residence, as PDF",
    kind: "G+1 house",
    lines: 13,
    area: "about 150 m²",
    areaM2: 150,
    format: "Text PDF",
    note: "The same BOQ, read from a PDF table",
  },
];

export function sampleFor(filename: string): SampleSheet | undefined {
  return SAMPLES.find((s) => s.file === filename);
}
