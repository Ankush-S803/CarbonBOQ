import Link from "next/link";

import { ElementStageChart } from "@/components/charts/ElementStageChart";
import { OpenSampleButton } from "@/components/OpenSampleButton";
import { CoverageNote, Headline } from "@/components/ResultsDashboard";
import { ErrorNote } from "@/components/StateNote";
import { formatPct, tonnes } from "@/lib/format";
import { serverFetch } from "@/lib/server";
import type { ProjectResult } from "@/lib/types";

export const dynamic = "force-dynamic";

const STEPS = [
  [
    "Read",
    "Excel, CSV or text PDF",
    "Finds the header row under title blocks, follows section headings, joins descriptions that wrap over two rows, skips subtotals, reads 1,25,000-style numbers and converts cft, sft and quintals.",
  ],
  [
    "Match",
    "Each line to a material",
    "Rules for wording that must be exact (M25, 1:2:4, Fe500D, GGBS, AAC) and a fuzzy ranker for the rest. Every match has a confidence score; weak ones are flagged for you to fix, never forced.",
  ],
  [
    "Convert",
    "BOQ unit to factor unit",
    "m³, m², nos, bags and tonnes become kg or m³ through density, thickness (read from “12 mm thick” in the description) or mass per unit. If a conversion is impossible the line says why.",
  ],
  [
    "Calculate",
    "EN 15978, A1–A5",
    "A1–A3 from the factor, A4 from mass × distance × freight factor, A5 from wastage and site energy. Results add up across elements, stages and materials.",
  ],
  [
    "Compare",
    "Swaps, carbon against cost",
    "GGBS or fly-ash concrete, AAC and fly-ash bricks, scrap-based rebar: each measured through the whole calculation, with the change in supply cost and ₹ per tonne saved.",
  ],
  [
    "Export",
    "Report section",
    "A PDF for IGBC, GRIHA or LEED documentation: totals, breakdowns, scenario, method, every factor's source and status, and the limits.",
  ],
] as const;

export default async function Home() {
  const result = await serverFetch<ProjectResult>("/api/sample-result");

  return (
    <div className="space-y-12">
      <section>
        <p className="max-w-3xl text-lg text-ink-2">
          <span className="font-serif text-2xl text-ink">CarbonBOQ</span> turns a construction bill
          of quantities into embodied carbon by building element and life-cycle stage, then shows
          which material swaps cut it and what they cost. Below is a live calculation of the
          bundled three-storey sample BOQ.
        </p>

        <div className="mt-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h1 className="text-2xl">
              Sample: G+2 RCC-frame residential building, 32 BOQ lines
            </h1>
            <div className="flex gap-3">
              <OpenSampleButton name="three_storey_building.xlsx" label="Open this BOQ in the calculator" />
              <Link href="/app" className="btn">
                Upload your own
              </Link>
            </div>
          </div>
          {result ? (
            <div className="mt-4 space-y-5">
              <Headline result={result} />
              <CoverageNote result={result} />
              <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
                <ElementStageChart groups={result.by_element} />
                <table className="ledger self-start">
                  <caption className="eyebrow mb-1 text-left">Largest materials</caption>
                  <thead>
                    <tr>
                      <th>Material</th>
                      <th className="num">tCO₂e</th>
                      <th className="num">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.by_material.slice(0, 6).map((m) => (
                      <tr key={m.key}>
                        <td>{m.label}</td>
                        <td className="num">{tonnes(m.total)}</td>
                        <td className="num">{formatPct(m.share)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="mt-4">
              <ErrorNote
                title="The live sample could not be calculated"
                message="The calculation server did not answer. Start the backend (make dev-backend) and reload."
              />
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="how">
        <h2 id="how" className="text-xl">
          What happens to a BOQ
        </h2>
        <table className="ledger mt-3">
          <thead>
            <tr>
              <th className="w-10">#</th>
              <th className="w-28">Step</th>
              <th className="w-56">From → to</th>
              <th>How</th>
            </tr>
          </thead>
          <tbody>
            {STEPS.map(([step, what, how], i) => (
              <tr key={step}>
                <td className="tnum text-ink-3">{i + 1}</td>
                <td className="font-semibold">{step}</td>
                <td>{what}</td>
                <td className="text-ink-2">{how}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section aria-labelledby="limits" className="grid gap-8 md:grid-cols-2">
        <div>
          <h2 id="limits" className="text-xl">
            What the numbers rest on
          </h2>
          <p className="mt-2 text-ink-2">
            Every emission factor names its source (ICE v3.0, CEA grid database, UK freight
            factors) and a status. Factors marked <em>verify</em> were recalled, derived from an
            assumed concrete mix, or are non-Indian proxies; the dashboard and the PDF state how
            much of the total rests on them. Cost rates are indicative estimates, not a published
            schedule.
          </p>
          <p className="mt-2">
            <Link href="/methodology">Read the methodology and the full factor table</Link>
          </p>
        </div>
        <div>
          <h2 className="text-xl">What it does not do</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
            <li>Stages B (use), C (end of life) and D are not calculated.</li>
            <li>MEP services and lump-sum lines without quantities are left out, and listed.</li>
            <li>It is not a compliant whole-building LCA for LEED; it is a fast first estimate.</li>
            <li>Scanned PDFs need OCR first.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
