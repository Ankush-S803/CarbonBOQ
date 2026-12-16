import {
  ChartDrawing,
  MatchDrawing,
  ReportDrawing,
  SheetDrawing,
} from "./illustrations";

const STEPS = [
  {
    title: "Upload the BOQ you priced",
    text: "Excel, CSV or a PDF with selectable text. It finds the header row, follows section headings, joins wrapped descriptions and reads Indian units and number formats as written.",
    Art: SheetDrawing,
  },
  {
    title: "Check the matches",
    text: "Each line is matched to a material with a confidence score. Weak matches are flagged for you, never forced, and AI assist can suggest a catalogue material for them.",
    Art: MatchDrawing,
  },
  {
    title: "See where the carbon sits",
    text: "A1–A5 totals by element, stage and material, the hotspots, and how much of the result rests on factors still to verify.",
    Art: ChartDrawing,
  },
  {
    title: "Try swaps, then export",
    text: "Switch on lower-carbon options such as GGBS concrete or AAC blocks and see the saving and the change in supply cost. Export a PDF for IGBC, GRIHA or LEED notes, or the lines as Excel.",
    Art: ReportDrawing,
  },
];

export function HowItWorks() {
  return (
    <ol className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
      {STEPS.map((s, i) => (
        <li key={s.title} className="flex flex-col">
          <div className="border-b border-rule pb-3">
            <div className="mx-auto max-w-[11rem]">
              <s.Art />
            </div>
          </div>
          <p className="mt-4 font-mono text-xs text-accent-ink">Step {i + 1}</p>
          <h3 className="mt-1 text-lg">{s.title}</h3>
          <p className="mt-2 text-sm text-ink-2">{s.text}</p>
        </li>
      ))}
    </ol>
  );
}
