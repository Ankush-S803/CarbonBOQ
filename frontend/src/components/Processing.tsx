"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";

import { formatBytes, titleFromFilename } from "@/lib/title";
import { useMotion } from "@/lib/motion";

export type StageState = "waiting" | "running" | "done" | "failed";

export interface StageView {
  key: "read" | "match" | "convert" | "calculate";
  label: string;
  state: StageState;
  /** What the server reported for this stage once it answered. */
  detail?: string;
}

export interface ProcessingSource {
  name: string;
  size?: number;
  kind: string;
}

const WAKE_AFTER_MS = 6_000;

/**
 * The four stages a BOQ goes through, each ticked when the API response that covers it
 * comes back (upload: read + match; results: convert + calculate).
 */
export function Processing({
  source,
  stages,
}: {
  source: ProcessingSource;
  stages: StageView[];
}) {
  const m = useMotion();
  const waiting = stages.some((s) => s.state === "running");
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setSlow(true), WAKE_AFTER_MS);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [waiting]);

  return (
    <section
      aria-labelledby="processing-h"
      className="mx-auto max-w-2xl"
      data-testid="processing"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ink pb-3">
        <h2 id="processing-h" className="text-xl">
          Reading {titleFromFilename(source.name)}
        </h2>
        <p className="font-mono text-xs text-ink-2">
          {source.name}
          {source.size !== undefined &&
            ` (${formatBytes(source.size)}, ${source.kind})`}
        </p>
      </div>
      <ol className="mt-2" aria-live="polite">
        {stages.map((s, i) => (
          <li
            key={s.key}
            className="grid grid-cols-[2rem_1fr] items-start gap-3 border-b border-rule py-3"
          >
            <span
              aria-hidden
              className={`mt-0.5 flex h-6 w-6 items-center justify-center rounded-full border font-mono text-xs ${
                s.state === "done"
                  ? "border-ink bg-ink text-paper"
                  : s.state === "running"
                    ? "border-accent text-accent-ink"
                    : s.state === "failed"
                      ? "border-bad text-bad"
                      : "border-rule text-ink-3"
              }`}
            >
              {s.state === "done" ? (
                <motion.svg
                  viewBox="0 0 12 12"
                  className="h-3 w-3"
                  initial={false}
                >
                  <motion.path
                    d="M2 6.5 5 9.5 10 3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    initial={{ pathLength: m.reduced ? 1 : 0 }}
                    animate={{ pathLength: 1 }}
                    transition={m.layoutShift}
                  />
                </motion.svg>
              ) : s.state === "failed" ? (
                "!"
              ) : (
                i + 1
              )}
            </span>
            <div>
              <p className={s.state === "waiting" ? "text-ink-3" : "text-ink"}>
                {s.label}
                <span className="sr-only">
                  {" "}
                  {s.state === "done"
                    ? "done"
                    : s.state === "running"
                      ? "in progress"
                      : s.state === "failed"
                        ? "failed"
                        : "waiting"}
                </span>
                {s.state === "running" && (
                  <span
                    aria-hidden
                    className="ml-2 inline-block h-2 w-2 animate-pulse rounded-full bg-accent align-middle"
                  />
                )}
              </p>
              {s.detail && <p className="text-sm text-ink-2">{s.detail}</p>}
            </div>
          </li>
        ))}
      </ol>
      {slow && waiting && (
        <p
          role="status"
          className="mt-4 border-l-4 border-warn bg-warn-wash px-4 py-2 text-sm"
        >
          The calculation server is waking up. It runs on a free plan that
          sleeps when idle, so the first request can take 30 to 60 seconds. This
          page carries on by itself.
        </p>
      )}
    </section>
  );
}
