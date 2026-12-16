import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Hotspots } from "@/components/results/Hotspots";
import { Waterfall } from "@/components/results/Waterfall";
import { CoverageNote } from "@/components/ResultsDashboard";
import { StageBar } from "@/components/StageBar";
import { WakeRetry } from "@/components/WakeRetry";
import { formatPct, tonnes } from "@/lib/format";
import { serverFetch } from "@/lib/server";
import type { Project, ProjectResult, ScenarioBreakdown } from "@/lib/types";

type Params = { params: Promise<{ id: string }> };

async function load(id: string) {
  const [project, result, breakdown] = await Promise.all([
    serverFetch<Project>(`/api/projects/${encodeURIComponent(id)}`),
    serverFetch<ProjectResult>(`/api/projects/${encodeURIComponent(id)}/results`),
    serverFetch<ScenarioBreakdown>(`/api/projects/${encodeURIComponent(id)}/scenario/steps`),
  ]);
  return project && result && breakdown ? { project, result, breakdown } : null;
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const project = await serverFetch<Project>(`/api/projects/${encodeURIComponent(id)}`);
  return {
    title: project ? project.name : "Shared result",
    description:
      "Embodied carbon (EN 15978 A1–A5) for a construction BOQ, calculated with CarbonBOQ.",
    robots: { index: false, follow: false },
  };
}

const date = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** Read-only result for a project, for sharing. Nothing on it can be changed. */
export default async function SharedResult({ params }: Params) {
  const { id } = await params;
  const data = await load(id);
  if (!data) {
    // A sleeping backend and a missing project look alike from here: ask /health.
    const alive = await serverFetch<{ status: string }>("/api/health");
    if (alive) notFound();
    return (
      <div className="mx-auto max-w-6xl px-4 py-12">
        <WakeRetry what="This shared result" />
      </div>
    );
  }
  const { project, result, breakdown } = data;
  const s = result.stages;
  const sc = breakdown.scenario;
  return (
    <article className="mx-auto max-w-6xl space-y-10 px-4 py-10 sm:px-6">
      <header className="border-b border-ink pb-4">
        <p className="label">Shared result, read only</p>
        <h1 className="mt-1 text-[clamp(2rem,4vw,3rem)] leading-tight">
          {project.name}
        </h1>
        <p className="mt-1 font-mono text-xs text-ink-3">
          {project.filename}, {project.items.length} lines, created{" "}
          {date.format(new Date(project.created_at))}
        </p>
      </header>

      <section className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <p className="label">
            Embodied carbon, A1–A5{sc.applied.length ? ", with swaps" : ""}
          </p>
          <p className="font-serif text-[clamp(2.8rem,6vw,4.2rem)] leading-none">
            <span className="tnum" data-testid="shared-total">
              {tonnes(result.total_kgco2e)}
            </span>
            <span className="unit">tCO₂e</span>
          </p>
          {result.intensity_kgco2e_m2 !== null && (
            <p className="mt-2 text-sm text-ink-2">
              {Math.round(result.intensity_kgco2e_m2).toLocaleString("en-IN")}{" "}
              kgCO₂e per m² on{" "}
              {result.assumptions.built_up_area_m2?.toLocaleString("en-IN")} m²
              built-up area
            </p>
          )}
          <div className="mt-5">
            <StageBar
              parts={{ a1a3: s.a1a3, a4: s.a4, a5: s.a5w + s.a5s }}
              total={result.total_kgco2e}
              label="Embodied carbon by stage"
            />
          </div>
        </div>
        <div>
          {sc.applied.length > 0 ? (
            <>
              <h2 className="text-lg">
                {sc.applied.length} swap{sc.applied.length > 1 ? "s" : ""}{" "}
                applied, saving{" "}
                <span className="text-saved">
                  {tonnes(sc.saved_kgco2e)} t ({formatPct(sc.saved_share)})
                </span>
              </h2>
              <div className="mt-3">
                <Waterfall breakdown={breakdown} />
              </div>
            </>
          ) : (
            <p className="text-sm text-ink-2">
              This is the baseline: no lower-carbon swaps were applied.
            </p>
          )}
        </div>
      </section>

      <CoverageNote result={result} />
      <Hotspots groups={result.by_material} total={result.total_kgco2e} />

      <footer className="space-y-3 border-t border-rule pt-4 text-sm text-ink-2">
        <p>
          A first estimate for design decisions, not a verified whole-building
          LCA. Factors marked “verify” and indicative cost rates need checking
          before any submission. Method and sources:{" "}
          <Link href="/methodology">methodology</Link>.
        </p>
        <p>
          <Link
            className="btn btn-primary"
            href={`/app?project=${project.id}&step=results`}
          >
            Open in the calculator
          </Link>
        </p>
      </footer>
    </article>
  );
}
