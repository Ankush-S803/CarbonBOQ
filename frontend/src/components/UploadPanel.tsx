"use client";

import { useRef, useState } from "react";

const SAMPLES = [
  {
    file: "small_residential.csv",
    title: "Small residence",
    note: "G+1 house, about 150 m², clean CSV, 13 lines",
  },
  {
    file: "three_storey_building.xlsx",
    title: "Three-storey building",
    note: "G+2 RCC frame, about 900 m², sectioned Excel, 32 lines",
  },
  {
    file: "messy_boq.xlsx",
    title: "Messy estimate",
    note: "cft/sft units, wrapped rows, subtotals, a typo, a missing grade",
  },
];

const ACCEPT = ".xlsx,.xlsm,.csv,.pdf";

export function UploadPanel({
  busy,
  onFile,
  onSample,
}: {
  busy: boolean;
  onFile: (file: File) => void;
  onSample: (name: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
      <div>
        <label
          htmlFor="boq-file"
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files[0];
            if (f) onFile(f);
          }}
          className={`flex min-h-52 cursor-pointer flex-col items-center justify-center border-2 border-dashed px-6 py-10 text-center ${
            dragging ? "border-accent bg-accent-wash" : "border-rule bg-[#fbf9f4] hover:border-ink-3"
          }`}
        >
          <span className="font-serif text-xl">Drop a BOQ here, or choose a file</span>
          <span className="mt-2 text-sm text-ink-2">
            Excel (.xlsx), CSV, or a PDF with selectable text. Up to 10 MB.
          </span>
          <span className="mt-1 text-sm text-ink-3">
            Needs a description column and a quantity column; a unit column helps.
          </span>
          <span className="btn btn-primary mt-4" aria-hidden>
            Choose file
          </span>
        </label>
        <input
          ref={input}
          id="boq-file"
          data-testid="file-input"
          type="file"
          accept={ACCEPT}
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
            e.target.value = "";
          }}
        />
      </div>
      <div>
        <p className="eyebrow">Or start from a sample BOQ</p>
        <ul className="mt-2 divide-y divide-rule border-y border-rule">
          {SAMPLES.map((s) => (
            <li key={s.file} className="flex items-center justify-between gap-3 py-2">
              <div>
                <p className="font-medium">{s.title}</p>
                <p className="text-xs text-ink-3">{s.note}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <a className="text-xs" href={`/api/samples/${s.file}`} download>
                  Download
                </a>
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => onSample(s.file)}
                >
                  Use
                </button>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-ink-3">
          Files are stored on this server only to calculate and export your results.
        </p>
      </div>
    </div>
  );
}
