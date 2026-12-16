"use client";

import { useEffect, useState } from "react";

const GIVE_UP_MS = 180_000;
const POLL_MS = 4_000;

/**
 * Shown when a server-rendered page could not reach the backend. Free-plan hosts put
 * idle services to sleep, so this checks /api/health until the backend answers, then
 * reloads the page. After a few minutes it stops and offers a manual retry.
 */
export function WakeRetry({ what }: { what: string }) {
  const [elapsed, setElapsed] = useState(0);
  const [gaveUp, setGaveUp] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    let stopped = false;
    const started = Date.now();
    const tick = setInterval(() => {
      if (!stopped) setElapsed(Math.round((Date.now() - started) / 1000));
    }, 1000);
    (async () => {
      while (!stopped && Date.now() - started < GIVE_UP_MS) {
        try {
          const res = await fetch("/api/health", { cache: "no-store" });
          if (res.ok) {
            window.location.reload();
            return;
          }
        } catch {
          /* not up yet */
        }
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
      if (!stopped) setGaveUp(true);
    })();
    return () => {
      stopped = true;
      clearInterval(tick);
    };
  }, [round]);

  if (gaveUp) {
    return (
      <div role="alert" className="border-l-4 border-bad bg-bad-wash px-4 py-3">
        <p className="font-semibold text-bad">
          The calculation server is not responding
        </p>
        <p className="mt-1 text-sm text-ink">
          {what} could not be loaded. Please try again in a few minutes.
        </p>
        <button
          type="button"
          className="btn mt-2"
          onClick={() => {
            setGaveUp(false);
            setElapsed(0);
            setRound((r) => r + 1);
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  return (
    <div
      role="status"
      aria-live="polite"
      className="border-l-4 border-warn bg-warn-wash px-4 py-3"
    >
      <p className="flex items-center gap-3 font-semibold text-ink">
        <span
          aria-hidden
          className="inline-block h-3 w-3 animate-pulse rounded-full bg-accent"
        />
        Starting the calculation server…
      </p>
      <p className="mt-1 text-sm text-ink-2">
        It sleeps when nobody has used it for a while and takes up to a minute
        to wake. {what} will appear by itself when it is ready
        {elapsed > 0 && (
          <>
            {" "}
            (<span className="tnum">{elapsed}</span> s)
          </>
        )}
        .
      </p>
    </div>
  );
}
