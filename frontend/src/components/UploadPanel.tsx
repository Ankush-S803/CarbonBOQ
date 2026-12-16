"use client";

import { useState } from "react";

import { ACCEPTED, MAX_MB, validateFile } from "@/lib/title";

/** Facts about the bundled files (see samples/README.md). */
const SAMPLES = [
  {
    file: "three_storey_building.xlsx",
    title: "Three-storey building",
    kind: "G+2 RCC frame",
    lines: 32,
    area: "about 900 m²",
    format: "Excel",
    note: "Title block, section headings, MT/Cum/Sqm units, an LS item",
  },
  {
    file: "messy_boq.xlsx",
    title: "Messy estimate",
    kind: "Row house, revised by hand",
    lines: 12,
    area: "not stated",
    format: "Excel",
    note: "cft/sft units, wrapped rows, subtotals, a typo, a missing grade",
  },
  {
    file: "small_residential.csv",
    title: "Small residence",
    kind: "G+1 house",
    lines: 13,
    area: "about 150 m²",
    format: "CSV",
    note: "Clean CSV with a header row",
  },
  {
    file: "small_residential.pdf",
    title: "Small residence, as PDF",
    kind: "G+1 house",
    lines: 13,
    area: "about 150 m²",
    format: "Text PDF",
    note: "The same BOQ, read from a PDF table",
  },
];

export function UploadPanel({
  busy,
  onFile,
  onSample,
}: {
  busy: boolean;
  onFile: (file: File) => void;
  onSample: (name: string) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const [invalid, setInvalid] = useState<string | null>(null);

  function take(file: File | undefined) {
    if (!file) return;
    const problem = validateFile(file);
    setInvalid(problem);
    if (!problem) onFile(file);
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div>
        <label
          htmlFor="boq-file"
          onDragEnter={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null))
              setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            take(e.dataTransfer.files[0]);
          }}
          data-dragging={dragging || undefined}
          className={`group relative flex min-h-80 cursor-pointer flex-col justify-between border-[1.5px] px-6 py-6 transition-[border-color,background-color] duration-200 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent sm:px-8 ${
            dragging
              ? "drafting-grid border-solid border-accent bg-accent-wash"
              : "border-dashed border-rule-strong bg-sheet hover:border-ink-3"
          }`}
        >
          <span className="label">Your BOQ</span>
          <span>
            <span
              className="block font-serif text-2xl leading-tight"
              aria-live="polite"
            >
              {dragging
                ? "Release to read"
                : "Drop a BOQ here, or choose a file"}
            </span>
            <span className="mt-3 block max-w-md text-sm text-ink-2">
              Excel, CSV, or a PDF with selectable text, up to {MAX_MB} MB. It
              needs a description column and a quantity column; a unit column
              helps.
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-3">
            <span className="btn btn-primary" aria-hidden>
              Choose file
            </span>
            <span className="font-mono text-xs text-ink-3">
              {ACCEPTED.join("  ")}
            </span>
          </span>
          <input
            id="boq-file"
            data-testid="file-input"
            type="file"
            accept={ACCEPTED.join(",")}
            className="sr-only"
            disabled={busy}
            aria-describedby={invalid ? "file-problem" : undefined}
            onChange={(e) => {
              take(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {invalid && (
          <p
            id="file-problem"
            role="alert"
            className="mt-3 border-l-4 border-bad bg-bad-wash px-4 py-2 text-sm"
          >
            <span className="font-semibold text-bad">
              That file could not be read.{" "}
            </span>
            {invalid}
          </p>
        )}
        <p className="mt-3 text-xs text-ink-3">
          Files are stored on this server only to calculate and export your
          results. Delete a project from the recent list at any time.
        </p>
      </div>

      <div>
        <h2 className="text-lg">Or open a sample BOQ</h2>
        <ul className="mt-3 grid gap-4 sm:grid-cols-2">
          {SAMPLES.map((s) => (
            <li
              key={s.file}
              className="group/sheet flex flex-col border border-ink bg-sheet transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-[0_2px_0_var(--rule-strong)]"
            >
              <div className="flex-1 px-4 pb-3 pt-3">
                <p className="font-serif text-lg leading-snug">{s.title}</p>
                <p className="text-sm text-ink-2">{s.kind}</p>
                <p className="mt-2 text-xs text-ink-3">{s.note}</p>
              </div>
              <dl className="grid grid-cols-3 border-t border-ink text-xs">
                <div className="px-3 py-1.5">
                  <dt className="label">Lines</dt>
                  <dd className="tnum">{s.lines}</dd>
                </div>
                <div className="border-l border-rule px-3 py-1.5">
                  <dt className="label">Area</dt>
                  <dd>{s.area}</dd>
                </div>
                <div className="border-l border-rule px-3 py-1.5">
                  <dt className="label">Format</dt>
                  <dd>{s.format}</dd>
                </div>
              </dl>
              <div className="flex items-center justify-between border-t border-ink px-3 py-2">
                <a className="text-xs" href={`/api/samples/${s.file}`} download>
                  Download file
                </a>
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => onSample(s.file)}
                  aria-label={`Open sample: ${s.title}`}
                >
                  Open
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
