import Link from "next/link";

import { AiSection } from "@/components/landing/AiSection";
import { BuildingSection } from "@/components/landing/BuildingSection";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { StageCards } from "@/components/landing/StageCards";
import { OpenSampleButton } from "@/components/OpenSampleButton";

export default function Home() {
  return (
    <div className="space-y-24 pb-8">
      <section
        aria-labelledby="hero"
        className="grid items-start gap-12 pt-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:pt-10"
      >
        <div className="max-w-xl lg:pt-6">
          <h1 id="hero" className="text-display text-ink">
            Find the carbon in your BOQ, and the swaps that cut it.
          </h1>
          <p className="mt-6 text-lg text-ink-2">
            Every building is carbon before it is used: in the cement, the
            steel, the bricks, the trucks and the site. Upload the bill of
            quantities you already priced and CarbonBOQ shows where that carbon
            sits, stage by stage, and what lower-carbon swaps would change, in
            rupees as well as tonnes.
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
            Excel, CSV or text PDF. No account needed. M25, Fe500D, AAC, cft and
            lakh-style numbers read as written.
          </p>
        </div>
        <BuildingSection />
      </section>

      <section aria-labelledby="stages-h" className="space-y-8">
        <header className="max-w-2xl">
          <p className="section-no">§ 01</p>
          <h2 id="stages-h" className="mt-1 text-3xl">
            Where a building&apos;s carbon comes from
          </h2>
          <p className="mt-3 text-ink-2">
            Embodied carbon is counted in stages set out in EN 15978. CarbonBOQ
            covers the three that happen before the building opens. Open each
            one to see what it counts.
          </p>
        </header>
        <StageCards />
      </section>

      <section aria-labelledby="how" className="space-y-10">
        <header className="max-w-2xl">
          <p className="section-no">§ 02</p>
          <h2 id="how" className="mt-1 text-3xl">
            From a BOQ to a report in four steps
          </h2>
        </header>
        <HowItWorks />
      </section>

      <section aria-labelledby="ai-h" className="space-y-8">
        <header className="max-w-2xl">
          <p className="section-no">§ 03</p>
          <h2 id="ai-h" className="mt-1 text-3xl">
            AI assist, with you in charge
          </h2>
          <p className="mt-3 text-ink-2">
            Two optional helpers built on Google Gemini. They suggest and
            explain; you decide.
          </p>
        </header>
        <AiSection />
      </section>

      <section aria-labelledby="rests" className="space-y-8">
        <header className="max-w-2xl">
          <p className="section-no">§ 04</p>
          <h2 id="rests" className="mt-1 text-3xl">
            What the results rest on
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
            <p className="mt-5 border-l-2 border-warn pl-4 text-sm text-ink-2">
              Factors that are recalled, derived or non-Indian proxies are
              marked <em>verify</em>. The dashboard and the PDF state how much
              of every result rests on them.
            </p>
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
          </div>
        </div>
      </section>
    </div>
  );
}
