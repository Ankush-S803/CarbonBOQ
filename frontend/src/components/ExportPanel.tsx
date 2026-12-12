"use client";

import { useState } from "react";

const SCHEMES = [
  { key: "IGBC", label: "IGBC" },
  { key: "GRIHA", label: "GRIHA" },
  { key: "LEED", label: "LEED" },
] as const;

export function ExportPanel({ projectId, swapsApplied }: { projectId: string; swapsApplied: number }) {
  const [scheme, setScheme] = useState<string>("IGBC");
  return (
    <section className="panel p-4" aria-labelledby="export-heading">
      <h3 id="export-heading" className="text-lg">
        Export report section
      </h3>
      <p className="mt-1 text-xs text-ink-3">
        A PDF with the totals, element and stage breakdown,{" "}
        {swapsApplied > 0 ? "the applied swap scenario" : "available swaps"}, line items, method,
        factor sources and limitations. It supports documentation; it does not claim a credit.
      </p>
      <fieldset className="mt-3">
        <legend className="eyebrow">Rating system</legend>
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
  );
}
