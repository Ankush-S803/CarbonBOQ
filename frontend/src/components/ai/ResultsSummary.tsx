"use client";

import { useState } from "react";

import { api } from "@/lib/api";

import { Sparkle } from "./Sparkle";
import { useAiStatus } from "./useAiStatus";

/**
 * A plain-English summary written by Gemini from this project's results. The server
 * rejects any summary that states a number not in the results. `version` changes whenever
 * the results do, and a summary of older results is not shown.
 */
export function ResultsSummary({
  projectId,
  version,
}: {
  projectId: string;
  version: string;
}) {
  const status = useAiStatus();
  const [summary, setSummary] = useState<{
    version: string;
    text: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ version: string; text: string } | null>(
    null,
  );

  if (!status?.enabled) return null;

  async function explain() {
    const asked = version;
    setBusy(true);
    setError(null);
    try {
      const s = await api.aiSummary(projectId);
      setSummary({ version: asked, text: s.text });
    } catch (e) {
      setError({
        version: asked,
        text: e instanceof Error ? e.message : "Gemini could not be reached.",
      });
    } finally {
      setBusy(false);
    }
  }

  const current = summary?.version === version ? summary.text : null;
  const failed = error?.version === version ? error.text : null;

  return (
    <section
      aria-labelledby="ai-summary-h"
      className="panel px-4 py-4 sm:px-5"
      data-testid="ai-summary"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-prose">
          <h2 id="ai-summary-h" className="flex items-center gap-2 text-lg">
            <Sparkle className="h-4 w-4 text-accent" />
            Explain my results
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            A short note for a client or a rating submission, written from these
            results only.
          </p>
        </div>
        <button type="button" className="btn" onClick={explain} disabled={busy}>
          {busy ? "Writing…" : current ? "Write again" : "Explain my results"}
        </button>
      </div>
      <div aria-live="polite">
        {busy && (
          <p className="mt-3 text-sm text-ink-3">
            Waiting for Gemini. This can take a minute or two when it is busy.
          </p>
        )}
        {failed && (
          <p
            role="alert"
            className="mt-3 border-l-4 border-bad bg-bad-wash px-3 py-2 text-sm"
          >
            {failed}
          </p>
        )}
        {current && (
          <figure className="mt-4">
            <div className="max-w-prose space-y-3 font-serif text-[1.05rem] leading-relaxed text-ink">
              {current
                .split(/\n\s*\n/)
                .filter(Boolean)
                .map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
            </div>
            <figcaption className="mt-3 text-xs text-ink-3">
              Written by Gemini from these results. Check before use.
            </figcaption>
          </figure>
        )}
      </div>
    </section>
  );
}
