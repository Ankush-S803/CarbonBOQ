"use client";

import { useState } from "react";

import { toast } from "@/lib/toast";

const SCHEMES = [
  { key: "IGBC", label: "IGBC" },
  { key: "GRIHA", label: "GRIHA" },
  { key: "LEED", label: "LEED" },
] as const;

export function ExportPanel({
  projectId,
  swapsApplied,
}: {
  projectId: string;
  swapsApplied: number;
}) {
  const [scheme, setScheme] = useState<string>("IGBC");

  async function copyLink() {
    const url = `${window.location.origin}/p/${projectId}`;
    try {
      await navigator.clipboard.writeText(url);
      toast("Read-only link copied");
    } catch {
      toast(`Copy this link: ${url}`, "ok", 8000);
    }
  }

  return (
    <div className="space-y-4">
      <section className="panel p-4" aria-labelledby="export-heading">
        <h3 id="export-heading" className="text-lg">
          Report section
        </h3>
        <p className="mt-1 text-xs text-ink-3">
          A PDF with the totals, element and stage breakdown,{" "}
          {swapsApplied > 0 ? "the applied swap scenario" : "available swaps"},
          line items, method, factor sources and limitations. It supports
          documentation; it does not claim a credit.
        </p>
        <fieldset className="mt-3">
          <legend className="label">Rating system</legend>
          <div className="mt-1 flex gap-3 text-sm">
            {SCHEMES.map((s) => (
              <label key={s.key} className="flex items-center gap-1">
                <input
                  type="radio"
                  name="scheme"
                  value={s.key}
                  checked={scheme === s.key}
                  onChange={() => setScheme(s.key)}
                />
                {s.label}
              </label>
            ))}
          </div>
        </fieldset>
        <a
          className="btn btn-primary mt-3"
          href={`/api/projects/${projectId}/report.pdf?scheme=${scheme}`}
          download
          data-testid="export-pdf"
        >
          Download PDF
        </a>
      </section>

      <section className="panel p-4" aria-labelledby="data-heading">
        <h3 id="data-heading" className="text-lg">
          Line results
        </h3>
        <p className="mt-1 text-xs text-ink-3">
          Every line with its stages, plus the scenario summary, for your own
          spreadsheet.
        </p>
        <div className="mt-3 flex gap-2">
          <a
            className="btn"
            href={`/api/projects/${projectId}/export.csv`}
            download
            data-testid="export-csv"
          >
            CSV
          </a>
          <a
            className="btn"
            href={`/api/projects/${projectId}/export.xlsx`}
            download
            data-testid="export-xlsx"
          >
            Excel
          </a>
        </div>
      </section>

      <section className="panel p-4" aria-labelledby="share-heading">
        <h3 id="share-heading" className="text-lg">
          Share
        </h3>
        <p className="mt-1 text-xs text-ink-3">
          A read-only page with these results. Anyone with the link can see it;
          it is not listed or indexed.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            className="btn"
            onClick={copyLink}
            data-testid="copy-share"
          >
            Copy link
          </button>
          <a
            className="btn btn-quiet"
            href={`/p/${projectId}`}
            target="_blank"
            rel="noopener"
          >
            Open the page
          </a>
        </div>
      </section>
    </div>
  );
}
