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
