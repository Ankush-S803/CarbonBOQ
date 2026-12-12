"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { AssumptionsPanel } from "@/components/AssumptionsPanel";
import { ExportPanel } from "@/components/ExportPanel";
import { ResultsDashboard } from "@/components/ResultsDashboard";
import { type ItemPatch, ReviewTable } from "@/components/ReviewTable";
import { ErrorNote, LoadingNote } from "@/components/StateNote";
import { SwapPanel } from "@/components/SwapPanel";
import { UploadPanel } from "@/components/UploadPanel";
import { ApiError, api } from "@/lib/api";
import type {
  Assumptions,
  MaterialOption,
  Project,
  ProjectResult,
  Scenario,
  SwapEvaluation,
} from "@/lib/types";

type Step = "upload" | "review" | "results";

const STEPS: { key: Step; label: string }[] = [
  { key: "upload", label: "Upload BOQ" },
  { key: "review", label: "Check matches" },
  { key: "results", label: "Results and swaps" },
];

type ResultsBundle = [ProjectResult, ProjectResult, SwapEvaluation[], Scenario];

function fetchResults(pid: string): Promise<ResultsBundle> {
  return Promise.all([api.results(pid), api.results(pid, true), api.swaps(pid), api.scenario(pid)]);
}

function message(e: unknown): string {
  return e instanceof ApiError || e instanceof Error ? e.message : "Something went wrong.";
}

export function Workbench() {
  const router = useRouter();
  const params = useSearchParams();
  const projectId = params.get("project");
  const step: Step = (params.get("step") as Step) ?? (projectId ? "review" : "upload");

  const [project, setProject] = useState<Project | null>(null);
  const [materials, setMaterials] = useState<MaterialOption[]>([]);
  const [result, setResult] = useState<ProjectResult | null>(null);
  const [baseline, setBaseline] = useState<ProjectResult | null>(null);
  const [swaps, setSwaps] = useState<SwapEvaluation[]>([]);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ title: string; message: string } | null>(null);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [swapBusy, setSwapBusy] = useState<string | null>(null);
  const [resultsFor, setResultsFor] = useState<string | null>(null);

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
    api.materials().then(setMaterials).catch(() => setMaterials([]));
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
      })
      .catch((e) => {
        if (!cancelled) setError({ title: "Could not open this project", message: message(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, project?.id]);

  const applyResults = useCallback((pid: string, data: ResultsBundle) => {
    const [r, b, s, sc] = data;
    setResult(r);
    setBaseline(b);
    setSwaps(s);
    setScenario(sc);
    setResultsFor(pid);
  }, []);

  const refreshResults = useCallback(
    async (pid: string) => applyResults(pid, await fetchResults(pid)),
    [applyResults],
  );

  const activeProject = project && project.id === projectId ? project : null;
  const needResults = step === "results" && !!activeProject && resultsFor !== activeProject.id;

  useEffect(() => {
    if (!needResults || !projectId) return;
    let cancelled = false;
    fetchResults(projectId)
      .then((data) => {
        if (!cancelled) applyResults(projectId, data);
      })
      .catch((e) => {
        if (!cancelled) setError({ title: "Calculation failed", message: message(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [needResults, projectId, applyResults]);

  const loadingLabel =
    busy ??
    (error
      ? null
      : projectId && !activeProject
        ? "Loading project…"
        : needResults
          ? "Calculating embodied carbon…"
          : null);

  async function startFrom(load: () => Promise<Project>) {
    setError(null);
    setBusy("Reading the BOQ and matching materials…");
    try {
      const p = await load();
      setProject(p);
      setResultsFor(null);
      go("review", p.id);
    } catch (e) {
      setError({ title: "That file could not be read", message: message(e) });
    } finally {
      setBusy(null);
    }
  }

  async function patchItem(itemId: number, patch: ItemPatch) {
    if (!project) return;
    setSavingId(itemId);
    try {
      const updated = await api.patchItem(project.id, itemId, patch);
      setProject({ ...project, items: project.items.map((i) => (i.id === itemId ? updated : i)) });
      setResultsFor(null);
      setError(null);
    } catch (e) {
      setError({ title: "Change not saved", message: message(e) });
    } finally {
      setSavingId(null);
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
          if (other.code !== s.code && other.from_code === s.from_code && other.applied_item_ids.length) {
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

  const current = STEPS.findIndex((s) => s.key === step);

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <div>
          <h1 className="text-2xl">{activeProject ? activeProject.name : "New calculation"}</h1>
          {activeProject && (
            <p className="text-sm text-ink-3">
              {activeProject.filename} · {activeProject.items.length} lines · matcher:{" "}
              {activeProject.matcher}
            </p>
          )}
        </div>
        {activeProject && (
          <button type="button" className="btn" onClick={() => go("upload", null)}>
            Start a new BOQ
          </button>
        )}
      </div>

      <nav aria-label="Steps" className="mt-4 border-b border-rule">
        <ol className="flex flex-wrap gap-6">
          {STEPS.map((s, i) => {
            const enabled = s.key === "upload" || !!activeProject;
            const active = s.key === step;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  disabled={!enabled}
                  aria-current={active ? "step" : undefined}
                  onClick={() => go(s.key, s.key === "upload" ? null : projectId)}
                  className={`-mb-px border-b-2 pb-2 text-sm ${
                    active
                      ? "border-accent font-semibold text-ink"
                      : "border-transparent text-ink-2 hover:text-ink disabled:text-ink-3"
                  }`}
                >
                  <span className="tnum mr-1 text-ink-3">{i + 1}</span>
                  {s.label}
                  {i < current && <span className="sr-only"> (done)</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="mt-6 space-y-4">
        {error && (
          <ErrorNote
            title={error.title}
            message={error.message}
            action={
              <button type="button" className="btn" onClick={() => setError(null)}>
                Dismiss
              </button>
            }
          />
        )}
        {loadingLabel && <LoadingNote label={loadingLabel} />}

        {step === "upload" && (
          <UploadPanel
            busy={loadingLabel !== null}
            onFile={(f) => startFrom(() => api.upload(f))}
            onSample={(name) => startFrom(() => api.fromSample(name))}
          />
        )}

        {step === "review" && activeProject && (
          <>
            <ReviewTable
              items={activeProject.items}
              materials={materials}
              warnings={activeProject.parse_warnings}
              onPatch={patchItem}
              savingId={savingId}
            />
            <div className="flex justify-end">
              <button type="button" className="btn btn-primary" onClick={() => go("results")}>
                Calculate embodied carbon
              </button>
            </div>
          </>
        )}

        {step === "results" && activeProject && result && !loadingLabel && (
          <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_18rem]">
            <div className="min-w-0 space-y-10">
              <ResultsDashboard result={result} />
              <section aria-labelledby="swaps-heading">
                <h2 id="swaps-heading" className="text-xl">
                  Lower-carbon swaps
                </h2>
                <div className="mt-3">
                  <SwapPanel
                    swaps={swaps}
                    scenario={scenario}
                    baselineElements={baseline?.by_element ?? []}
                    scenarioElements={result.by_element}
                    busyCode={swapBusy}
                    onToggle={toggleSwap}
                  />
                </div>
              </section>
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
      </div>
    </div>
  );
}
