"use client";

import { dismiss, useToasts } from "@/lib/toast";

export function Toaster() {
  const toasts = useToasts();
  return (
    <div
      aria-live="polite"
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex flex-col items-center gap-2 px-4"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast-in pointer-events-auto flex items-center gap-4 border px-4 py-2 text-sm shadow-[0_2px_0_var(--rule-strong)] ${
            t.tone === "bad" ? "border-bad bg-bad-wash" : "border-ink bg-sheet"
          }`}
        >
          <span>{t.text}</span>
          <button
            type="button"
            className="text-xs text-ink-2 underline"
            onClick={() => dismiss(t.id)}
          >
            Dismiss
          </button>
        </div>
      ))}
    </div>
  );
}
