"use client";

import { useState } from "react";

import { Crane, Factory, Truck } from "./illustrations";

const STAGES = [
  {
    id: "a1a3",
    code: "A1–A3",
    name: "Making the materials",
    Art: Factory,
    color: "border-a1a3",
    text: "Quarrying, processing and manufacturing: cement kilns, steel furnaces, brick kilns. CarbonBOQ multiplies each BOQ quantity by a sourced emission factor for its material, after converting the unit (cubic metres, bags, numbers, tonnes) to the factor's own.",
  },
  {
    id: "a4",
    code: "A4",
    name: "Carrying them to site",
    Art: Truck,
    color: "border-a4",
    text: "Trucks from plant, kiln or yard to your site. CarbonBOQ works out each material's mass, then multiplies mass by a transport distance and a freight factor. You can change the distances in the assumptions.",
  },
  {
    id: "a5",
    code: "A5",
    name: "Building it",
    Art: Crane,
    color: "border-a5",
    text: "Material that is wasted on site, plus the diesel and grid power used to build. CarbonBOQ adds a wastage share for each material and site energy from the Indian grid factor.",
  },
] as const;

/** The three EN 15978 stages the calculator covers, as cards you can open. */
export function StageCards() {
  const [open, setOpen] = useState<string>("a1a3");
  const stage = STAGES.find((s) => s.id === open) ?? STAGES[0];
  return (
    <div>
      <div className="grid gap-4 sm:grid-cols-3">
        {STAGES.map((s) => {
          const on = s.id === open;
          return (
            <button
              key={s.id}
              type="button"
              aria-pressed={on}
              aria-controls="stage-detail"
              onClick={() => setOpen(s.id)}
              className={`group grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-4 rounded-[3px] sm:flex sm:flex-col sm:items-stretch border bg-sheet p-4 text-left transition-colors duration-150 motion-reduce:transition-none ${
                on
                  ? `${s.color} border-2 shadow-[0_1px_0_var(--rule)]`
                  : "border-rule hover:border-rule-strong"
              }`}
            >
              <span className="row-span-2 block transition-transform sm:px-2 duration-300 group-hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0">
                <s.Art />
              </span>
              <span className="self-end font-mono text-xs text-ink-3 sm:mt-3 sm:self-auto">
                {s.code}
              </span>{" "}
              <span className="self-start font-serif text-lg text-ink sm:self-auto">
                {s.name}
              </span>
            </button>
          );
        })}
      </div>
      <div
        id="stage-detail"
        aria-live="polite"
        className={`mt-4 border-l-2 pl-4 ${stage.color}`}
      >
        <p className="text-ink">
          <span className="font-mono text-sm text-ink-3">{stage.code}</span>{" "}
          {stage.name}
        </p>
        <p className="mt-1 max-w-prose text-ink-2">{stage.text}</p>
      </div>
    </div>
  );
}
