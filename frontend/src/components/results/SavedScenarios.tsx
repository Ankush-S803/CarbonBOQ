"use client";

import { useEffect, useState } from "react";

import { ApiError, api } from "@/lib/api";
import { formatRupees, tonnes } from "@/lib/format";
import { toast } from "@/lib/toast";
import type { SavedScenario, Scenario } from "@/lib/types";

const MAX = 3;

function sameSwaps(a: string[], b: string[]) {
  return a.length === b.length && a.every((c, i) => c === b[i]);
}

/** Save up to three named sets of swaps per project and compare them side by side. */
export function SavedScenarios({
  projectId,
  current,
  version,
  onApplied,
}: {
  projectId: string;
  current: Scenario | null;
  /** Changes whenever the project's results change, so the comparison is recomputed. */
  version: string;
  onApplied: () => Promise<void>;
}) {
  const [list, setList] = useState<SavedScenario[] | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .savedScenarios(projectId)
      .then((l) => !cancelled && setList(l))
      .catch(() => !cancelled && setList([]));
    return () => {
      cancelled = true;
    };
  }, [projectId, version]);

  const applied = current?.applied ?? [];
  const full = (list?.length ?? 0) >= MAX;

  async function run(key: string, fn: () => Promise<void>, done: string) {
    setBusy(key);
    try {
      await fn();
      setList(await api.savedScenarios(projectId));
      toast(done);
    } catch (e) {
      toast(
        e instanceof ApiError ? e.message : "That did not work. Try again.",
        "bad",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="saved-h" data-testid="saved-scenarios">
      <h3 id="saved-h" className="text-lg">
        Saved scenarios
      </h3>
      <p className="text-sm text-ink-2">
        Keep up to {MAX} sets of swaps for this project and compare them.
      </p>
      <form
        className="mt-3 flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n) return;
          void run(
            "save",
            async () => {
              await api.saveScenario(projectId, n);
              setName("");
            },
            `Saved “${n}”`,
          );
        }}
      >
        <label htmlFor="scenario-name" className="sr-only">
          Scenario name
        </label>
        <input
          id="scenario-name"
          className="field w-64 max-w-full"
          placeholder={
            applied.length ? "Name, e.g. GGBS and AAC" : "Apply a swap first"
          }
          maxLength={80}
          value={name}
          disabled={!applied.length || full}
          onChange={(e) => setName(e.target.value)}
        />
        <button
          type="submit"
          className="btn"
          disabled={!applied.length || full || !name.trim() || busy !== null}
        >
          Save these swaps
        </button>
        {full && (
          <span className="text-xs text-ink-3">
            All {MAX} kept. Delete one to save another.
          </span>
        )}
      </form>

      {list && list.length > 0 && (
        <div className="mt-4 overflow-x-auto">
          <table className="ledger">
            <thead>
              <tr>
                <th scope="col">Scenario</th>
                <th scope="col" className="num">
                  Total t
                </th>
                <th scope="col" className="num">
                  Saved t
                </th>
                <th scope="col" className="num">
                  Supply cost
                </th>
                <th scope="col" className="num">
                  ₹ per t saved
                </th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => {
                const sc = s.scenario;
                const isCurrent =
                  sameSwaps(s.swaps, applied) &&
                  !!current &&
                  Math.abs(current.scenario_kgco2e - sc.scenario_kgco2e) < 1;
                const per =
                  sc.cost_delta_inr !== null && sc.saved_kgco2e > 0
                    ? sc.cost_delta_inr / (sc.saved_kgco2e / 1000)
                    : null;
                return (
                  <tr key={s.id}>
                    <td>
                      <span className="font-medium">{s.name}</span>
                      {isCurrent && (
                        <span className="badge ml-2 text-ink-2">current</span>
                      )}
                      <span className="block font-mono text-xs text-ink-3">
                        {s.swaps.join(", ") || "no swap fits now"}, {s.lines}{" "}
                        lines
                      </span>
                      {s.stale_lines > 0 && (
                        <span className="block text-xs text-warn">
                          {s.stale_lines} line{s.stale_lines > 1 ? "s" : ""}{" "}
                          changed material since saving and{" "}
                          {s.stale_lines > 1 ? "are" : "is"} left out
                        </span>
                      )}
                    </td>
                    <td className="num">{tonnes(sc.scenario_kgco2e)}</td>
                    <td className="num text-saved">
                      −{tonnes(sc.saved_kgco2e)}
                    </td>
                    <td className="num">
                      {sc.cost_delta_inr === null
                        ? "no rate"
                        : `${sc.cost_delta_inr > 0 ? "+" : ""}${formatRupees(sc.cost_delta_inr)}`}
                    </td>
                    <td className="num">
                      {per === null ? "n/a" : formatRupees(per)}
                    </td>
                    <td className="num whitespace-nowrap">
                      <button
                        type="button"
                        className="btn"
                        disabled={busy !== null || isCurrent}
                        onClick={() =>
                          run(
                            `apply-${s.id}`,
                            async () => {
                              await api.applySaved(projectId, s.id);
                              await onApplied();
                            },
                            `Applied “${s.name}”`,
                          )
                        }
                        aria-label={`Apply ${s.name}`}
                      >
                        Apply
                      </button>{" "}
                      <button
                        type="button"
                        className="btn btn-quiet"
                        disabled={busy !== null}
                        onClick={() =>
                          run(
                            `del-${s.id}`,
                            () => api.deleteSaved(projectId, s.id),
                            `Deleted “${s.name}”`,
                          )
                        }
                        aria-label={`Delete ${s.name}`}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
