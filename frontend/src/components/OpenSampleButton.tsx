"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { api } from "@/lib/api";

export function OpenSampleButton({
  name,
  label,
  className = "btn btn-primary",
}: {
  name: string;
  label: string;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const p = await api.fromSample(name);
            router.push(`/app?project=${p.id}&step=review`);
          } catch (e) {
            setError(
              e instanceof Error ? e.message : "Could not open the sample.",
            );
            setBusy(false);
          }
        }}
      >
        {busy ? "Opening…" : label}
      </button>
      {error && (
        <span role="alert" className="mt-1 text-xs text-bad">
          {error}
        </span>
      )}
    </span>
  );
}
