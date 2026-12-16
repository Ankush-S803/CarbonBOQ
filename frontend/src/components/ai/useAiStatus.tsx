"use client";

import { useEffect, useState } from "react";

import { api } from "@/lib/api";
import type { AIStatus } from "@/lib/types";

let cached: Promise<AIStatus | null> | null = null;

/** For tests: forget the server's answer. */
export function resetAiStatus() {
  cached = null;
}

/** Whether the server has AI assist on; null while asking (or if it can't be reached). */
export function useAiStatus(): AIStatus | null {
  const [status, setStatus] = useState<AIStatus | null>(null);
  useEffect(() => {
    let live = true;
    cached ??= api.aiStatus().catch(() => null);
    cached.then((s) => {
      if (live) setStatus(s);
    });
    return () => {
      live = false;
    };
  }, []);
  return status;
}

export function Sparkle({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden
      className={className}
      fill="currentColor"
    >
      <path d="M8 0.8 9.4 5.6 14.2 7 9.4 8.4 8 13.2 6.6 8.4 1.8 7 6.6 5.6Z" />
      <path d="M13 10.6l.6 1.8 1.8.6-1.8.6-.6 1.8-.6-1.8-1.8-.6 1.8-.6Z" />
    </svg>
  );
}
