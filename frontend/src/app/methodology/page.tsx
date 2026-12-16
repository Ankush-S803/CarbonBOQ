import type { Metadata } from "next";

import { FactorBadge } from "@/components/Badges";
import { WakeRetry } from "@/components/WakeRetry";
import { serverFetch } from "@/lib/server";
import type { FactorStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Methodology — CarbonBOQ" };
export const dynamic = "force-dynamic";

interface Factor {
  code: string;
  material: string;
  category: string;
  declared_unit: string;
  kgco2e_per_unit: number;
  status: FactorStatus;
  source: string;
  source_detail: string;
  year: number | null;
  region: string;
  notes: string;
  derivation: string;
}

interface Reference {
  factors: Factor[];
  activity_factors: {
    code: string;
    description: string;
    unit: string;
    kgco2e_per_unit: number;
    source: string;
    source_detail: string;
    year: number | null;
    region: string;
    status: FactorStatus;
    notes: string;
  }[];
  category_defaults: {
    category: string;
    a4_distance_km: number;
    a4_mode: string;
    a5_waste_rate: number;
    source: string;
    status: FactorStatus;
  }[];
  cost_rates: {
    material_code: string;
    unit: string;
    rate_inr: number;
    basis: string;
    source: string;
    status: FactorStatus;
  }[];
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mt-10">
      <h2 id={id} className="text-xl">
        {title}
      </h2>
      <div className="mt-3 space-y-3 text-ink-2">{children}</div>
    </section>
  );
}

export default async function Methodology() {
  const ref = await serverFetch<Reference>("/api/reference");
  const names = new Map(ref?.factors.map((f) => [f.code, f.material]) ?? []);
  const counts = ref
    ? {
        cited: ref.factors.filter((f) => f.status === "cited").length,
        verify: ref.factors.filter((f) => f.status === "needs_verification")
          .length,
      }
    : null;

  return (
    <article className="max-w-5xl">
      <h1 className="text-3xl">Methodology</h1>
      <p className="mt-3 text-lg text-ink-2">
        How CarbonBOQ turns BOQ lines into kgCO₂e, which data it uses, and where
        the result is approximate.
      </p>
      <nav aria-label="On this page" className="mt-4 text-sm">
        <ol className="flex flex-wrap gap-x-5 gap-y-1">
          {[
            ["scope", "Scope"],
            ["formulas", "Formulas"],
            ["matching", "Matching"],
            ["factors", "Emission factors"],
            ["a4a5", "A4 and A5"],
            ["costs", "Costs and swaps"],
            ["limits", "Limits"],
          ].map(([id, label]) => (
            <li key={id}>
              <a href={`#${id}`}>{label}</a>
            </li>
          ))}
        </ol>
      </nav>

      <Section id="scope" title="Scope">
        <p>
          The calculation follows EN 15978 (assessment of buildings) and uses
          product data in the sense of EN 15804. It covers the{" "}
          <strong>product and construction stages</strong> only:
        </p>
        <table className="ledger">
          <thead>
            <tr>
              <th>Module</th>
              <th>What it covers</th>
              <th>How CarbonBOQ estimates it</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="font-medium">A1–A3</td>
              <td>
                Raw material supply, transport to the factory, manufacturing
              </td>
              <td>BOQ quantity × emission factor</td>
            </tr>
            <tr>
              <td className="font-medium">A4</td>
              <td>Transport from factory gate to site</td>
              <td>Mass × assumed distance × road freight factor</td>
            </tr>
            <tr>
              <td className="font-medium">A5</td>
              <td>Construction and installation</td>
              <td>
                Material wastage, plus site energy (a percentage, or metered kWh
                and diesel)
              </td>
            </tr>
            <tr className="text-ink-3">
              <td>B1–B7, C1–C4, D</td>
              <td>
                Use, maintenance, replacement, end of life, beyond the boundary
              </td>
              <td>Not calculated</td>
            </tr>
          </tbody>
        </table>
        <p>
          Biogenic carbon stored in timber is excluded. Results are in kgCO₂e
          (GWP).
        </p>
      </Section>

      <Section id="formulas" title="Formulas">
        <pre className="overflow-x-auto border border-rule bg-sheet p-4 font-mono text-sm text-ink">
          {`A1–A3 = Q_declared × EF
         Q_declared = BOQ quantity converted to the factor's declared unit
A4    = (mass_kg / 1000) × distance_km × EF_freight          [kgCO₂e/t·km]
A5w   = WR / (1 − WR) × (A1–A3 + A4)                          wastage
A5s   = p × Σ(A1–A3)          or   kWh × EF_grid + litres × EF_diesel
Total = Σ(A1–A3 + A4 + A5w) + A5s`}
        </pre>
        <p>
          The wastage factor WR/(1−WR) follows the RICS whole-life carbon
          method: to install 1 t of material with a 5% wastage rate you must
          make and deliver 1/0.95 t. Site energy (A5s) is a project-level
          figure; in the element and material breakdowns it is shared out in
          proportion to A1–A3 so that the breakdowns add up to the total.
        </p>
        <p>
          <strong>Hand check.</strong> 120 m³ of M25 (factor 333.39 kgCO₂e/m³,
          density 2,400 kg/m³): A1–A3 = 120 × 333.39 = 40,006.8; A4 = 288 t × 30
          km × 0.107 = 924.5; A5w = 0.05/0.95 × 40,931.3 = 2,154.3; line total
          43,085.6 kgCO₂e. This case is in the test suite.
        </p>
        <p>
          Unit conversion uses the material&apos;s density, thickness or mass
          per unit. For m² items the thickness written in the description (“12
          mm thick”, “half brick”) is used before the material&apos;s default.
          If no conversion is possible the line is shown as “not calculated”
          with the reason; it is never guessed.
        </p>
      </Section>

      <Section id="matching" title="Matching BOQ lines to materials">
        <p>
          A rule layer handles wording that must be exact: concrete grades (M25,
          M-25, nominal mixes such as 1:2:4 → M15), blended binders (GGBS, fly
          ash, PPC), TMT/Fe500 reinforcement, masonry types, and site work with
          no permanent material (excavation, shuttering, anti-termite), which is
          counted as out of scope. Everything else is ranked by TF-IDF on
          character n-grams blended with fuzzy token matching over each
          material&apos;s name and aliases. This needs no API key or download
          and tolerates typos. With <code>CARBONBOQ_MATCHER=embeddings</code>{" "}
          and sentence-transformers installed, sentence embeddings replace
          TF-IDF.
        </p>
        <p>
          Confidence is 0–1. Below 0.6 a line is flagged “check” in the review
          step: for example a concrete line without a grade (M20 assumed), a
          blend without its own factor, an m² line without a thickness, or a
          lump-sum unit. Below 0.3 the line is left unmatched instead of being
          forced onto a wrong material.
        </p>
      </Section>

      <Section id="factors" title="Emission factors (A1–A3)">
        <p>
          Every row names its source and a status.{" "}
          <FactorBadge status="cited" /> means the value is taken from the named
          source. <FactorBadge status="needs_verification" /> means it was
          recalled from the source without the document at hand, derived from an
          assumed mix, or is a non-Indian proxy. These rows are listed in{" "}
          <code>docs/DATA_TODO.md</code>. Concrete and mortar factors are not
          typed in: they are computed from an assumed cementitious content per
          m³ × ICE v3.0 constituent factors (CEM I 0.912, GGBS 0.083, fly ash
          0.008, aggregate 0.00747 kgCO₂e/kg). The arithmetic is shown in each
          row.
        </p>
        {counts && (
          <p>
            <span className="tnum font-semibold text-ink">
              {ref?.factors.length}
            </span>{" "}
            materials: <span className="tnum">{counts.cited}</span> cited,{" "}
            <span className="tnum">{counts.verify}</span> need verification.
          </p>
        )}
        {ref ? (
          <div className="overflow-x-auto">
            <table className="ledger" data-testid="factor-table">
              <thead>
                <tr>
                  <th>Material</th>
                  <th className="num">kgCO₂e</th>
                  <th>per</th>
                  <th>Source</th>
                  <th>Year, region</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {ref.factors.map((f) => (
                  <tr key={f.code}>
                    <td className="min-w-48">
                      {f.material}
                      <p className="font-mono text-xs text-ink-3">{f.code}</p>
                    </td>
                    <td className="num">
                      {f.kgco2e_per_unit.toLocaleString("en-IN")}
                    </td>
                    <td>{f.declared_unit}</td>
                    <td className="min-w-64 text-xs">
                      <span className="font-medium text-ink">{f.source}</span>
                      {f.source_detail && <span>. {f.source_detail}</span>}
                      {f.notes && (
                        <p className="mt-0.5 text-ink-3">{f.notes}</p>
                      )}
                    </td>
                    <td className="text-xs">
                      {f.year} {f.region}
                    </td>
                    <td>
                      {f.status === "n/a" ? (
                        <span className="text-xs text-ink-3">n/a</span>
                      ) : (
                        <FactorBadge status={f.status} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <WakeRetry what="The live factor table" />
        )}
      </Section>

      <Section id="a4a5" title="A4 transport and A5 construction">
        <p>
          A4 distances are <strong>assumptions</strong> per material category (a
          ready-mix plant in the city, a regional cement plant, a steel
          stockyard, a local kiln), all by diesel truck. A5 wastage rates follow
          the RICS 2017 defaults as far as the author recalls them, and
          otherwise are CarbonBOQ assumptions. Site energy defaults to 2% of
          A1–A3: also a CarbonBOQ assumption, not a published rate. Enter
          metered or estimated kWh and diesel in the calculator to replace it;
          the grid factor is the CEA CO₂ Baseline Database weighted average.
        </p>
        {ref && (
          <div className="grid gap-6 lg:grid-cols-2">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Category</th>
                  <th className="num">A4 km</th>
                  <th className="num">A5 wastage</th>
                </tr>
              </thead>
              <tbody>
                {ref.category_defaults
                  .filter((c) => c.category !== "excluded")
                  .map((c) => (
                    <tr key={c.category}>
                      <td>{c.category}</td>
                      <td className="num">{c.a4_distance_km}</td>
                      <td className="num">
                        {(c.a5_waste_rate * 100).toFixed(0)}%
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <table className="ledger">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th className="num">kgCO₂e</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {ref.activity_factors.map((a) => (
                  <tr key={a.code}>
                    <td>
                      {a.description}
                      <p className="text-xs text-ink-3">per {a.unit}</p>
                    </td>
                    <td className="num">{a.kgco2e_per_unit}</td>
                    <td className="text-xs">
                      {a.source} ({a.year}, {a.region}){" "}
                      <FactorBadge status={a.status} />
                      {a.notes && <p className="text-ink-3">{a.notes}</p>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section id="costs" title="Costs and swaps">
        <p>
          A swap replaces a material on the lines where it appears while keeping
          the line&apos;s function: walls keep their volume (brick → AAC), steel
          keeps its mass, floors keep their area. Each swap is measured against
          the baseline by running the whole A1–A5 calculation again, so
          transport, wastage and site energy move with it. The cost change is
          the supply cost after minus before. ₹ per tonne saved is the cost
          change divided by the tonnes saved; a negative value means the swap
          saves both carbon and money.
        </p>
        <p>
          <strong>
            All cost rates are indicative estimates by the author, not from a
            published schedule.
          </strong>{" "}
          Replace them with the current CPWD DSR or local supplier quotes before
          relying on a cost change.
        </p>
        {ref && (
          <div className="overflow-x-auto">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Material</th>
                  <th className="num">₹ per unit</th>
                  <th>Unit</th>
                  <th>Basis</th>
                </tr>
              </thead>
              <tbody>
                {ref.cost_rates.map((c) => (
                  <tr key={c.material_code}>
                    <td>{names.get(c.material_code) ?? c.material_code}</td>
                    <td className="num">
                      {c.rate_inr.toLocaleString("en-IN")}
                    </td>
                    <td>{c.unit}</td>
                    <td>{c.basis}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>

      <Section id="limits" title="Limits">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Most factors are UK or global (ICE). Indian materials, especially
            coal-based steel and clamp-kiln bricks, can differ widely. Indian
            EPDs should replace them as they become available.
          </li>
          <li>
            Concrete factors come from assumed cement contents, not the
            project&apos;s mix designs or the supplier&apos;s EPD.
          </li>
          <li>
            Mortar inside masonry is only counted when it is a separate BOQ
            line. Formwork is treated as temporary and not counted.
          </li>
          <li>
            MEP services, fixtures and lump-sum lines are not assessed. Excluded
            lines are listed in the results and the report.
          </li>
          <li>
            The result is a design-stage estimate with a wide uncertainty band
            that narrows as factors are verified. It is not a third-party
            verified LCA.
          </li>
        </ul>
      </Section>
    </article>
  );
}
