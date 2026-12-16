"use client";

import Link from "next/link";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div role="alert" className="max-w-xl py-10">
      <h1 className="text-3xl">This page could not be shown</h1>
      <p className="mt-3 text-ink-2">
        Something failed while drawing it. Your projects are safe on the server.
        Try again; if the free server was asleep it may need half a minute to
        wake.
      </p>
      {error.digest && (
        <p className="mt-2 font-mono text-xs text-ink-3">
          Reference {error.digest}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary" onClick={reset}>
          Try again
        </button>
        <Link href="/app" className="btn">
          Open the calculator
        </Link>
      </div>
    </div>
  );
}
