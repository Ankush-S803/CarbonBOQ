import Link from "next/link";

import { CountUp } from "@/components/CountUp";
import { BeforeAfter } from "@/components/landing/BeforeAfter";
import { HeroTotal } from "@/components/landing/HeroTotal";
import { Pipeline, type PipelineStep } from "@/components/landing/Pipeline";
import { OpenSampleButton } from "@/components/OpenSampleButton";
import { WakeRetry } from "@/components/WakeRetry";
import { formatPct, formatQty, formatRupees, tonnes } from "@/lib/format";
import { unitLabel } from "@/lib/labels";
import { serverFetch } from "@/lib/server";
import type { SampleShowcase } from "@/lib/types";

export const dynamic = "force-dynamic";

const kg = (v: number) => Math.round(v).toLocaleString("en-IN");

/** Each step illustrated with the same real line of the sample BOQ, as the API read it. */
function steps(data: SampleShowcase): PipelineStep[] {
  const idx = Math.max(
    0,
    data.lines.findIndex((l) => l.material_code === "CONC_M25"),
  );
  const line = data.lines[idx];
  const item =
    data.baseline.items.find((i) => i.id === idx) ?? data.baseline.items[0];
  const ggbs = data.swaps.find((s) => s.code === "M25_GGBS") ?? data.swaps[0];
  return [
    {
      title: "Read the BOQ",
      body: "Excel, CSV or a PDF with selectable text. It finds the header row under title blocks, follows section headings, joins wrapped descriptions, skips subtotals and reads 1,25,000-style numbers, cft, sft and quintals.",
      example: (
        <>
          “{line.description}”
          <br />
          <span className="text-ink">
            {formatQty(line.quantity)} {unitLabel(line.unit)}
          </span>
        </>
      ),
    },
    {
      title: "Match each line to a material",
      body: "Rules for wording that must be exact (M25, 1:2:4, Fe500D, GGBS, AAC) and a fuzzy ranker for the rest. Every match carries a confidence score; weak ones are flagged for you to fix, never forced.",
      example: (
        <>
          matched to <span className="text-ink">{line.material_code}</span>
          <br />
          {line.material}
          <br />
          confidence{" "}
          <span className="text-ink">{Math.round(line.confidence * 100)}%</span>
        </>
      ),
    },
    {
      title: "Convert the unit",
      body: "Cubic metres, square metres, numbers, bags and tonnes become the factor's declared unit through density, thickness (read from “12 mm thick”) or mass per unit. If a conversion is impossible the line says why.",
      example: (
        <>
          {formatQty(item.quantity)} {unitLabel(item.unit)} in the BOQ
          <br />
          factor declared per {unitLabel(item.declared_unit ?? "")}:{" "}
          <span className="text-ink">
            {formatQty(item.declared_quantity)}{" "}
            {unitLabel(item.declared_unit ?? "")}
          </span>
          <br />
          mass for transport{" "}
          <span className="text-ink">{kg(item.mass_kg)} kg</span>
        </>
      ),
    },
    {
      title: "Calculate A1–A5",
      body: "A1–A3 from the emission factor, A4 from mass × distance × freight factor, A5 from wastage and site energy. Lines add up by element, stage and material.",
      example: (
        <>
          A1–A3 <span className="text-ink">{kg(item.a1a3)}</span> kgCO₂e
          <br />
          A4 <span className="text-ink">{kg(item.a4)}</span> (
          {formatQty(item.a4_distance_km)} km)
          <br />
          A5 wastage <span className="text-ink">{kg(item.a5w)}</span>
          <br />
          line total <span className="text-ink">{kg(item.total)}</span> kgCO₂e
        </>
      ),
    },
    {
      title: "Compare swaps",
      body: "GGBS or fly-ash concrete, AAC and fly-ash blocks, scrap-based rebar. Each is run through the whole calculation, with the change in supply cost and the rupees per tonne saved.",
      example: ggbs ? (
        <>
          {ggbs.from_material}
          <br />→ {ggbs.to_material}
          <br />
          saves{" "}
          <span className="text-saved">{tonnes(ggbs.saved_kgco2e)} t</span>,
          cost{" "}
          <span className="text-ink">
            {ggbs.cost_delta_inr === null
              ? "no rate"
              : formatRupees(ggbs.cost_delta_inr)}
          </span>
        </>
      ) : (
        "No swap applies to this line."
      ),
    },
    {
      title: "Export the report",
      body: "A PDF section for IGBC, GRIHA or LEED documentation, with totals, breakdowns, the swap scenario, the method, every factor's source and status, and the limits. Line results also export as CSV or Excel.",
      example: (
        <>
          carbonboq_three_storey_building_GRIHA.pdf
          <br />
          totals, elements, stages, scenario,
          <br />
          factor sources, limits
        </>
      ),
    },
  ];
}

export default async function Home() {
  const data = await serverFetch<SampleShowcase>("/api/sample-scenario");

  return (
    <div className="space-y-24 pb-8">
      <section
        aria-labelledby="hero"
        className="grid items-start gap-12 pt-4 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:pt-10"
      >
        <div className="max-w-2xl">
          <h1 id="hero" className="text-display text-ink">
            Find the carbon in your BOQ, and the swaps that cut it.
          </h1>
          <p className="mt-6 max-w-xl text-lg text-ink-2">
            Upload the bill of quantities you already priced. CarbonBOQ matches
            every line to a sourced emission factor, reports EN 15978 A1–A5
            embodied carbon by element and stage, and prices each lower-carbon
            swap in rupees.
          </p>
          <div className="mt-8 flex flex-wrap items-start gap-3">
            <Link href="/app" className="btn btn-primary px-5 py-2.5 text-base">
              Upload a BOQ
            </Link>
            <OpenSampleButton
              name="three_storey_building.xlsx"
              label="Try the 3-storey sample"
              className="btn px-5 py-2.5 text-base"
            />
          </div>
          <p className="mt-4 text-sm text-ink-3">
            Excel, CSV or text PDF. No account, no API key. M25, Fe500D, AAC,
            1,25,000 and cft all read as written.
          </p>
        </div>

        {data ? (
          <HeroTotal result={data.baseline} />
        ) : (
          <WakeRetry what="The live sample result" />
        )}
      </section>

      {data && (
        <section aria-labelledby="before-after-h" className="space-y-8">
          <header className="max-w-2xl">
            <p className="section-no">§ 01</p>
            <h2 id="before-after-h" className="mt-1 text-3xl">
              Two swaps on the same building
            </h2>
            <p className="mt-3 text-ink-2">
              The sample&apos;s M25 concrete moved to 50% GGBS and its clay
              brick walls to AAC blocks, calculated live through the same A1–A5
              engine. Nothing else changes.
            </p>
          </header>
          <BeforeAfter data={data} />
        </section>
      )}

      {data && (
        <section aria-labelledby="how" className="space-y-10">
          <header className="max-w-2xl">
            <p className="section-no">§ 02</p>
            <h2 id="how" className="mt-1 text-3xl">
              What happens to one line of the BOQ
            </h2>
            <p className="mt-3 text-ink-2">
              Followed through all six steps: the first M25 line of the sample,
              with the numbers the server produced for it just now.
            </p>
          </header>
          <Pipeline steps={steps(data)} />
        </section>
      )}

      <section aria-labelledby="rests" className="space-y-8">
        <header className="max-w-2xl">
          <p className="section-no">§ 03</p>
          <h2 id="rests" className="mt-1 text-3xl">
            What the numbers rest on
          </h2>
        </header>
        <div className="grid gap-x-16 gap-y-10 border-t border-ink pt-8 md:grid-cols-2">
          <div>
            <h3 className="text-xl">Sources, each with a status</h3>
            <ul className="mt-3 space-y-3 text-ink-2">
              <li>
                <span className="text-ink">ICE database v3.0</span> for most
                material factors, with concrete grades derived from an assumed
                mix design.
              </li>
              <li>
                <span className="text-ink">CEA CO₂ baseline database</span> for
                Indian grid electricity in A5 site energy.
              </li>
              <li>
                <span className="text-ink">EN 15978 and EN 15804</span> for the
                module boundaries and the A1–A5 method; RICS whole-life carbon
                for the wastage factor.
              </li>
            </ul>
            {data && (
              <p className="mt-5 border-l-2 border-warn pl-4 text-sm text-ink-2">
                In this sample,{" "}
                <span className="tnum font-semibold text-ink">
                  <CountUp
                    value={data.baseline.coverage.flagged_factor_share * 100}
                    suffix="%"
                  />
                </span>{" "}
                of the total rests on factors marked <em>verify</em>: recalled,
                derived or non-Indian proxies. The dashboard and the PDF state
                this share for every BOQ.
              </p>
            )}
            <p className="mt-5">
              <Link href="/methodology">Read the method and every factor</Link>
            </p>
          </div>
          <div>
            <h3 className="text-xl">What it does not do</h3>
            <ul className="mt-3 space-y-3 text-ink-2">
              <li>Stages B (use), C (end of life) and D are not calculated.</li>
              <li>
                MEP services and lump-sum lines without quantities are left out,
                and listed.
              </li>
              <li>
                It is not a compliant whole-building LCA for LEED; it is a fast
                first estimate.
              </li>
              <li>Cost rates are indicative, not CPWD DSR or a quote.</li>
              <li>Scanned PDFs need OCR first.</li>
            </ul>
            {data && (
              <p className="mt-5 text-sm text-ink-3">
                Sample coverage: {data.baseline.coverage.calculated} of{" "}
                {data.baseline.coverage.items} lines calculated,{" "}
                {data.baseline.coverage.out_of_scope} out of scope,{" "}
                {data.baseline.coverage.unmatched} not matched (
                {formatPct(
                  data.baseline.coverage.items
                    ? data.baseline.coverage.calculated /
                        data.baseline.coverage.items
                    : 0,
                  0,
                )}{" "}
                calculated).
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
