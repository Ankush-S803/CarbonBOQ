"use client";

import { AnimatePresence, motion } from "motion/react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AssumptionsPanel } from "@/components/AssumptionsPanel";
import { ExportPanel } from "@/components/ExportPanel";
import {
  Processing,
  type ProcessingSource,
  type StageView,
} from "@/components/Processing";
import { LineResults, ResultsDashboard } from "@/components/ResultsDashboard";
import { MatchAssist } from "@/components/ai/MatchAssist";
import { ResultsSummary } from "@/components/ai/ResultsSummary";
import { type ItemPatch, ReviewTable } from "@/components/ReviewTable";
import {
  ErrorNote,
  LoadingNote,
  ResultsSkeleton,
  ReviewSkeleton,
} from "@/components/StateNote";
import { SwapPanel } from "@/components/SwapPanel";
import { UploadPanel } from "@/components/UploadPanel";
import { ProjectTitle } from "@/components/workbench/ProjectTitle";
import { RecentProjects } from "@/components/workbench/RecentProjects";
import { STEPS, type Step, StepNav } from "@/components/workbench/StepNav";
import { MaccChart } from "@/components/results/MaccChart";
import { SavedScenarios } from "@/components/results/SavedScenarios";
import { ScenarioTable } from "@/components/results/ScenarioTable";
import { Waterfall } from "@/components/results/Waterfall";
import { ApiError, api } from "@/lib/api";
import { useMotion } from "@/lib/motion";
import { FILTERS, type ReviewFilter } from "@/lib/review";
import { forgetProject, rememberProject, updateRecent } from "@/lib/recent";
import type {
  Assumptions,
  MaterialOption,
  Project,
  ProjectResult,
  ScenarioBreakdown,
  SwapEvaluation,
} from "@/lib/types";

const ScenarioChart = dynamic(
  () =>
    import("@/components/charts/ScenarioChart").then((m) => m.ScenarioChart),
  {
    ssr: false,
    loading: () => <div className="h-72 animate-pulse bg-paper-2" />,
  },
);

const STAGES: StageView[] = [
  { key: "read", label: "Read the rows", state: "waiting" },
  { key: "match", label: "Match each line to a material", state: "waiting" },
  {
    key: "convert",
    label: "Convert BOQ units to declared units",
    state: "waiting",
  },
  { key: "calculate", label: "Calculate A1–A5", state: "waiting" },
];

const HOLD_MS = 600;

function remember(p: Project, total?: number) {
  rememberProject({
    id: p.id,
    name: p.name,
    filename: p.filename,
    created_at: p.created_at,
    lines: p.items.length,
    total_kgco2e: total,
  });
}

const tonnes = (kg: number) =>
  (kg / 1000).toLocaleString("en-IN", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

type ResultsBundle = [
  ProjectResult,
  ProjectResult,
  SwapEvaluation[],
  ScenarioBreakdown,
];

function fetchResults(pid: string): Promise<ResultsBundle> {
  return Promise.all([
    api.results(pid),
    api.results(pid, true),
    api.swaps(pid),
    api.steps(pid),
  ]);
}

function message(e: unknown): string {
  return e instanceof ApiError || e instanceof Error
    ? e.message
    : "Something went wrong.";
}

export function Workbench() {
  const router = useRouter();
  const params = useSearchParams();
  const projectId = params.get("project");
  const filterParam = (FILTERS.find((f) => f.key === params.get("filter"))
    ?.key ?? "all") as ReviewFilter;
  const step: Step =
    (params.get("step") as Step) ?? (projectId ? "review" : "upload");

  const [project, setProject] = useState<Project | null>(null);
  const [materials, setMaterials] = useState<MaterialOption[]>([]);
  const [result, setResult] = useState<ProjectResult | null>(null);
  const [baseline, setBaseline] = useState<ProjectResult | null>(null);
  const [swaps, setSwaps] = useState<SwapEvaluation[]>([]);
  const [breakdown, setBreakdown] = useState<ScenarioBreakdown | null>(null);
  const scenario = breakdown?.scenario ?? null;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ title: string; message: string } | null>(
    null,
  );
  const [savingId, setSavingId] = useState<number | null>(null);
  const [swapBusy, setSwapBusy] = useState<string | null>(null);
  // Which project revision the loaded results belong to ("<id>:<rev>"); every edit bumps rev.
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const [rev, setRev] = useState(0);
  const [processing, setProcessing] = useState<{
    source: ProcessingSource;
    stages: StageView[];
  } | null>(null);
  const m = useMotion();
  // Direction of travel between steps, updated while rendering when the step changes.
  const [shown, setShown] = useState<{ step: Step; dir: number }>({
    step,
    dir: 1,
  });
  if (shown.step !== step) {
    const from = STEPS.findIndex((s) => s.key === shown.step);
    const to = STEPS.findIndex((s) => s.key === step);
    setShown({ step, dir: to >= from ? 1 : -1 });
    setProcessing(null);
  }

  const go = useCallback(
    (next: Step, id: string | null = projectId) => {
      const q = new URLSearchParams();
      if (id) q.set("project", id);
      if (next !== "upload") q.set("step", next);
      router.push(`/app${q.size ? `?${q}` : ""}`);
    },
    [projectId, router],
  );

  useEffect(() => {
    api
      .materials()
      .then(setMaterials)
      .catch(() => setMaterials([]));
  }, []);

  // Load the project named in the URL. State is only set from async callbacks.
  useEffect(() => {
    if (!projectId || project?.id === projectId) return;
    let cancelled = false;
    api
      .project(projectId)
      .then((p) => {
        if (cancelled) return;
        setProject(p);
        setResultsFor(null);
        remember(p);
      })
      .catch((e) => {
        if (!cancelled)
          setError({
            title: "Could not open this project",
            message: message(e),
          });
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, project?.id]);

  const applyResults = useCallback((key: string, data: ResultsBundle) => {
    const [r, b, s, sc] = data;
    setResult(r);
    setBaseline(b);
    setSwaps(s);
    setBreakdown(sc);
    setResultsFor(key);
    updateRecent(key.split(":")[0], { total_kgco2e: r.total_kgco2e });
  }, []);

  const resultsKey = projectId ? `${projectId}:${rev}` : null;
  const refreshResults = useCallback(
    async (pid: string) =>
      applyResults(`${pid}:${rev}`, await fetchResults(pid)),
    [applyResults, rev],
  );

  const activeProject = project && project.id === projectId ? project : null;
  const stale = !!activeProject && resultsFor !== resultsKey;
  const needResults = step === "results" && stale;
  // The review step keeps a provisional total in step with every edit.
  const wantResults = (step === "results" || step === "review") && stale;
  const provisional =
    result && resultsFor?.startsWith(`${projectId}:`) ? result : null;

  useEffect(() => {
    if (!wantResults || !projectId || !resultsKey) return;
    let cancelled = false;
    fetchResults(projectId)
      .then((data) => {
        if (!cancelled) applyResults(resultsKey, data);
      })
      .catch((e) => {
        if (!cancelled)
          setError({ title: "Calculation failed", message: message(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [wantResults, projectId, resultsKey, applyResults]);

  const loadingLabel =
    busy ??
    (error
      ? null
      : projectId && !activeProject
        ? "Loading project…"
        : needResults
          ? "Calculating embodied carbon…"
          : null);

  async function startFrom(
    load: () => Promise<Project>,
    source: ProcessingSource,
  ) {
    setError(null);
    let stages = STAGES.map(
      (st, i) => ({ ...st, state: i < 2 ? "running" : "waiting" }) as StageView,
    );
    const show = (next: StageView[]) => {
      stages = next;
      setProcessing({ source, stages });
    };
    const mark = (key: StageView["key"], patch: Partial<StageView>) =>
      show(stages.map((st) => (st.key === key ? { ...st, ...patch } : st)));
    show(stages);
    try {
      const p = await load();
      const needCheck = p.items.filter((i) => i.low_confidence).length;
      const matched = p.items.filter((i) => i.material_code).length;
      mark("read", {
        state: "done",
        detail: `${p.items.length} lines read${p.parse_warnings.length ? `, ${p.parse_warnings.length} rows set aside with a note` : ""}`,
      });
      mark("match", {
        state: "done",
        detail: `${matched} matched to a material, ${needCheck} to check by hand`,
      });
      mark("convert", { state: "running" });
      mark("calculate", { state: "running" });
      setProject(p);
      setResultsFor(null);
      remember(p);
      try {
        const r = await api.results(p.id);
        const c = r.coverage;
        mark("convert", {
          state: "done",
          detail: `${c.calculated} lines converted${c.out_of_scope ? `, ${c.out_of_scope} out of scope` : ""}${c.unmatched ? `, ${c.unmatched} without a material` : ""}`,
        });
        mark("calculate", {
          state: "done",
          detail: `Provisional total ${tonnes(r.total_kgco2e)} tCO₂e, before your checks`,
        });
        updateRecent(p.id, { total_kgco2e: r.total_kgco2e });
      } catch {
        // The project is saved; the review step works without a provisional total.
        mark("convert", {
          state: "failed",
          detail: "Will run again when you calculate",
        });
        mark("calculate", { state: "failed" });
      }
      await new Promise((res) => setTimeout(res, m.reduced ? 0 : HOLD_MS));
      go("review", p.id);
    } catch (e) {
      setProcessing(null);
      setError({ title: "That file could not be read", message: message(e) });
    }
  }

  async function renameProject(name: string) {
    if (!project) return;
    try {
      const p = await api.renameProject(project.id, name);
      setProject({ ...project, name: p.name });
      updateRecent(project.id, { name: p.name });
    } catch (e) {
      setError({ title: "Name not saved", message: message(e) });
    }
  }

  async function deleteRecent(id: string) {
    try {
      await api.deleteProject(id);
    } catch (e) {
      // Already gone from the server is fine: drop it from the list either way.
      if (!(e instanceof ApiError && e.status === 404)) {
        setError({ title: "Project not deleted", message: message(e) });
        return;
      }
    }
    forgetProject(id);
  }

  async function savePatch(pid: string, itemId: number, patch: ItemPatch) {
    const updated = await api.patchItem(pid, itemId, patch);
    setProject((p) =>
      p && p.id === pid
        ? { ...p, items: p.items.map((i) => (i.id === itemId ? updated : i)) }
        : p,
    );
    setRev((r) => r + 1);
  }

  async function patchItem(itemId: number, patch: ItemPatch) {
    if (!project) return;
    setSavingId(itemId);
    try {
      await savePatch(project.id, itemId, patch);
      setError(null);
    } catch (e) {
      setError({ title: "Change not saved", message: message(e) });
    } finally {
      setSavingId(null);
    }
  }

  async function bulkPatch(ids: number[], patch: ItemPatch) {
    if (!project) return;
    try {
      for (const id of ids) await savePatch(project.id, id, patch);
      setError(null);
    } catch (e) {
      setError({ title: "Not every line was changed", message: message(e) });
    }
  }

  async function saveAssumptions(a: Assumptions) {
    if (!project) return;
    setBusy("Recalculating…");
    try {
      const saved = await api.putAssumptions(project.id, a);
      setProject({ ...project, assumptions: saved });
      await refreshResults(project.id);
    } catch (e) {
      setError({ title: "Assumptions not saved", message: message(e) });
    } finally {
      setBusy(null);
    }
  }

  async function toggleSwap(s: SwapEvaluation, apply: boolean) {
    if (!project) return;
    setSwapBusy(s.code);
    try {
      if (apply) {
        // Only one swap per line: clear any other swap on the same material first.
        for (const other of swaps) {
          if (
            other.code !== s.code &&
            other.from_code === s.from_code &&
            other.applied_item_ids.length
          ) {
            await api.removeSwap(project.id, other.code);
          }
        }
        await api.applySwap(project.id, s.code);
      } else {
        await api.removeSwap(project.id, s.code);
      }
      await refreshResults(project.id);
    } catch (e) {
      setError({ title: "Swap not applied", message: message(e) });
    } finally {
      setSwapBusy(null);
    }
  }

  return (
    <div className="min-h-[80vh]">
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div className="min-w-0">
          {activeProject ? (
            <ProjectTitle
              key={activeProject.id}
              name={activeProject.name}
              onRename={renameProject}
            />
          ) : (
            <h1 className="text-2xl">New calculation</h1>
          )}
          {activeProject && (
            <p className="font-mono text-xs text-ink-3">
              {activeProject.filename}, {activeProject.items.length} lines,
              matcher {activeProject.matcher}
            </p>
          )}
        </div>
        {activeProject && (
          <button
            type="button"
            className="btn"
            onClick={() => go("upload", null)}
          >
            Start a new BOQ
          </button>
        )}
      </div>

      <StepNav
        step={step}
        hasProject={!!activeProject}
        onGo={(s) => go(s, s === "upload" ? null : projectId)}
      />

      <div className="mt-6 space-y-4">
        {error && (
          <ErrorNote
            title={error.title}
            message={error.message}
            action={
              <button
                type="button"
                className="btn"
                onClick={() => setError(null)}
              >
                Dismiss
              </button>
            }
          />
        )}
        {loadingLabel && <LoadingNote label={loadingLabel} />}
        {loadingLabel && !busy && step === "results" && <ResultsSkeleton />}
        {loadingLabel && !busy && step === "review" && !activeProject && (
          <ReviewSkeleton />
        )}

        <AnimatePresence mode="wait" initial={false} custom={shown.dir}>
          <motion.div
            key={step}
            custom={shown.dir}
            variants={m.slide}
            initial="enter"
            animate="center"
            exit="exit"
            className="space-y-4"
          >
            {step === "upload" &&
              (processing ? (
                <Processing
                  source={processing.source}
                  stages={processing.stages}
                />
              ) : (
                <>
                  <UploadPanel
                    busy={loadingLabel !== null}
                    onFile={(f) =>
                      startFrom(() => api.upload(f), {
                        name: f.name,
                        size: f.size,
                        kind: f.name.split(".").pop()?.toUpperCase() ?? "file",
                      })
                    }
                    onSample={(name) =>
                      startFrom(() => api.fromSample(name), {
                        name,
                        kind: "sample",
                      })
                    }
                  />
                  <RecentProjects
                    onOpen={(id) => go("review", id)}
                    onDelete={(p) => deleteRecent(p.id)}
                  />
                </>
              ))}

            {step === "review" && activeProject && (
              <div className="space-y-6">
                <MatchAssist
                  projectId={activeProject.id}
                  items={activeProject.items}
                  onAccept={(id, code) =>
                    savePatch(activeProject.id, id, { material_code: code })
                  }
                />
                <ReviewTable
                  key={activeProject.id}
                  items={activeProject.items}
                  materials={materials}
                  warnings={activeProject.parse_warnings}
                  onPatch={patchItem}
                  onBulk={bulkPatch}
                  savingId={savingId}
                  provisional={provisional}
                  pending={wantResults}
                  onCalculate={() => go("results")}
                  initialFilter={filterParam}
                />
              </div>
            )}

            {step === "results" && activeProject && result && !loadingLabel && (
              <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_18rem]">
                <div className="min-w-0 space-y-10">
                  <ResultsDashboard
                    result={result}
                    scenario={scenario}
                    projectId={activeProject.id}
                    filename={activeProject.filename}
                    onSetArea={(m2) =>
                      saveAssumptions({
                        ...activeProject.assumptions,
                        built_up_area_m2: m2,
                      })
                    }
                  />
                  <ResultsSummary
                    projectId={activeProject.id}
                    version={`${resultsFor ?? ""}:${rev}:${result.total_kgco2e}:${scenario?.applied.join(",") ?? ""}`}
                  />
                  <section
                    aria-labelledby="swaps-heading"
                    className="space-y-8"
                  >
                    <div>
                      <h2 id="swaps-heading" className="text-xl">
                        Lower-carbon swaps
                      </h2>
                      <div className="mt-3">
                        <SwapPanel
                          swaps={swaps}
                          scenario={scenario}
                          busyCode={swapBusy}
                          onToggle={toggleSwap}
                        />
                      </div>
                    </div>
                    {breakdown && breakdown.steps.length > 0 && (
                      <div className="grid gap-8 2xl:grid-cols-2">
                        <section aria-labelledby="waterfall-h">
                          <h3 id="waterfall-h" className="text-lg">
                            From baseline to these swaps
                          </h3>
                          <div className="mt-3">
                            <Waterfall breakdown={breakdown} />
                          </div>
                        </section>
                        <section aria-labelledby="scenario-chart">
                          <h3 id="scenario-chart" className="text-lg">
                            Baseline and with swaps, by element
                          </h3>
                          <div className="mt-3 space-y-4">
                            <ScenarioChart
                              baseline={baseline?.by_element ?? []}
                              scenario={result.by_element}
                            />
                            <ScenarioTable
                              baseline={baseline?.by_element ?? []}
                              scenario={result.by_element}
                            />
                          </div>
                        </section>
                      </div>
                    )}
                    {swaps.length > 0 && (
                      <section aria-labelledby="macc-h">
                        <h3 id="macc-h" className="text-lg">
                          Cost per tonne saved
                        </h3>
                        <div className="mt-3">
                          <MaccChart swaps={swaps} />
                        </div>
                      </section>
                    )}
                    <SavedScenarios
                      projectId={activeProject.id}
                      current={scenario}
                      version={resultsFor ?? ""}
                      onApplied={() => refreshResults(activeProject.id)}
                    />
                  </section>
                  <LineResults items={result.items} />
                </div>
                <aside className="space-y-4">
                  <ExportPanel
                    projectId={activeProject.id}
                    swapsApplied={scenario?.applied.length ?? 0}
                  />
                  <AssumptionsPanel
                    key={JSON.stringify(activeProject.assumptions)}
                    value={activeProject.assumptions}
                    note={result.site_energy_note}
                    onSave={saveAssumptions}
                    saving={busy !== null}
                  />
                </aside>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
