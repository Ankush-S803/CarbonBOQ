"use client";

/**
 * Recent projects, kept in localStorage on this device only. Every access is wrapped:
 * private modes and blocked storage simply mean an empty list.
 */
import { useSyncExternalStore } from "react";

export interface RecentProject {
  id: string;
  name: string;
  filename: string;
  created_at: string;
  lines: number;
  /** kgCO2e of the last calculation with applied swaps, if any was run. */
  total_kgco2e: number | null;
}

const KEY = "carbonboq-recent";
const MAX = 8;
const EMPTY: RecentProject[] = [];
const listeners = new Set<() => void>();
let cache: RecentProject[] | null = null;

function read(): RecentProject[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? (parsed as RecentProject[]).filter((p) => p && typeof p.id === "string")
      : [];
  } catch {
    return [];
  }
}

function write(list: RecentProject[]) {
  cache = list.slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage blocked: keep the in-memory list for this page */
  }
  listeners.forEach((l) => l());
}

export function recentProjects(): RecentProject[] {
  if (cache === null) cache = read();
  return cache;
}

export function rememberProject(
  p: Omit<RecentProject, "total_kgco2e"> & { total_kgco2e?: number | null },
) {
  const list = recentProjects();
  const prev = list.find((r) => r.id === p.id);
  const entry: RecentProject = {
    ...prev,
    ...p,
    total_kgco2e: p.total_kgco2e ?? prev?.total_kgco2e ?? null,
  };
  write([entry, ...list.filter((r) => r.id !== p.id)]);
}

export function updateRecent(id: string, patch: Partial<RecentProject>) {
  const list = recentProjects();
  if (!list.some((r) => r.id === id)) return;
  write(list.map((r) => (r.id === id ? { ...r, ...patch } : r)));
}

export function forgetProject(id: string) {
  write(recentProjects().filter((r) => r.id !== id));
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = read();
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useRecentProjects(): RecentProject[] {
  return useSyncExternalStore(subscribe, recentProjects, () => EMPTY);
}
