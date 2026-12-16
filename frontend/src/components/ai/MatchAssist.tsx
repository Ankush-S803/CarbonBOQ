"use client";

import { useState } from "react";

import { api } from "@/lib/api";
import type { LineItem, MatchSuggestion } from "@/lib/types";

import { Sparkle } from "./Sparkle";
import { useAiStatus } from "./useAiStatus";

type Row = MatchSuggestion & {
  state: "open" | "saving" | "accepted" | "dismissed";
};

/**
 * Asks Gemini for catalogue matches on the lines that need a check. Nothing changes until
 * the person accepts a suggestion; each acceptance is an ordinary edit of that line.
 */
export function MatchAssist({
  projectId,
  items,
  onAccept,
}: {
  projectId: string;
  items: Pick<
    LineItem,
    "id" | "row_ref" | "description" | "material" | "material_code"
  >[];
  onAccept: (itemId: number, materialCode: string) => Promise<void>;
}) {
  const status = useAiStatus();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!status) return null;

  async function check() {
    setBusy(true);
    setError(null);
    try {
      const found = await api.aiSuggest(projectId);
      setRows(found.map((s) => ({ ...s, state: "open" })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gemini could not be reached.");
    } finally {
      setBusy(false);
    }
  }

  function mark(id: number, state: Row["state"]) {
    setRows(
      (r) => r?.map((x) => (x.item_id === id ? { ...x, state } : x)) ?? null,
    );
  }

  async function accept(row: Row) {
    if (!row.material_code) return;
    mark(row.item_id, "saving");
    try {
      await onAccept(row.item_id, row.material_code);
      mark(row.item_id, "accepted");
    } catch (e) {
      mark(row.item_id, "open");
      setError(e instanceof Error ? e.message : "The change was not saved.");
    }
  }

  const byId = new Map(items.map((i) => [i.id, i]));
  const shown = rows?.filter((r) => r.state !== "dismissed") ?? [];

  return (
    <section
      aria-labelledby="ai-match-h"
      className="panel px-4 py-4 sm:px-5"
      data-testid="ai-match"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-prose">
          <h2 id="ai-match-h" className="flex items-center gap-2 text-lg">
            <Sparkle className="h-4 w-4 text-accent" />
            Check my matches with AI
          </h2>
          {status.enabled ? (
            <p className="mt-1 text-sm text-ink-2">
              Gemini reads the lines marked for a check and suggests a material
              from the catalogue. Nothing changes until you accept a suggestion.
            </p>
          ) : (
            <p className="mt-1 text-sm text-ink-2">
              AI assist is off on this server. Matching and checks work as
              usual.
            </p>
          )}
        </div>
        {status.enabled && (
          <button type="button" className="btn" onClick={check} disabled={busy}>
            {busy
              ? "Asking Gemini…"
              : rows
                ? "Check again"
                : "Check my matches"}
          </button>
        )}
      </div>

      <div aria-live="polite">
        {busy && (
          <p className="mt-3 text-sm text-ink-3">
            Waiting for Gemini. This can take a minute or two when it is busy.
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="mt-3 border-l-4 border-bad bg-bad-wash px-3 py-2 text-sm"
          >
            {error}
          </p>
        )}
        {rows && rows.length === 0 && (
          <p className="mt-3 text-sm text-ink-2">
            Nothing needs a check: every line has a confident or confirmed
            match.
          </p>
        )}
      </div>

      {shown.length > 0 && (
        <ul className="mt-4 divide-y divide-rule border-t border-rule">
          {shown.map((row) => {
            const item = byId.get(row.item_id);
            const agrees =
              !!row.material_code && row.material_code === item?.material_code;
            const verb = agrees ? "Confirm" : "Accept";
            return (
              <li
                key={row.item_id}
                className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
              >
                <div className="min-w-0 text-sm">
                  <p className="text-ink">
                    <span className="font-mono text-xs text-ink-3">
                      {row.row_ref}
                    </span>{" "}
                    {item?.description}
                  </p>
                  {agrees ? (
                    <p className="mt-1">
                      <span className="font-medium text-ink">
                        {row.material}
                      </span>
                      <span className="text-ink-3">
                        {" "}
                        (Gemini agrees with this match)
                      </span>
                    </p>
                  ) : (
                    <p className="mt-1">
                      <span className="text-ink-3">
                        {item?.material ?? "No match"}
                      </span>
                      <span aria-hidden className="px-1.5 text-ink-3">
                        ›
                      </span>
                      <span className="font-medium text-ink">
                        {row.material ?? "No catalogue material fits"}
                      </span>
                    </p>
                  )}
                  <p className="mt-1 text-ink-2">{row.reason}</p>
                </div>
                <div className="flex gap-2">
                  {row.state === "accepted" ? (
                    <span className="text-sm font-medium text-ok">
                      {agrees ? "Confirmed" : "Accepted"}
                    </span>
                  ) : (
                    <>
                      {row.material_code && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={row.state === "saving"}
                          aria-label={`${verb} ${row.material} for ${row.row_ref}`}
                          onClick={() => accept(row)}
                        >
                          {row.state === "saving" ? "Saving…" : verb}
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn btn-quiet"
                        aria-label={`Dismiss suggestion for ${row.row_ref}`}
                        onClick={() => mark(row.item_id, "dismissed")}
                      >
                        Dismiss
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
