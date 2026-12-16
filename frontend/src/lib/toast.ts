"use client";

/** A tiny toast queue: `toast("Link copied")`; <Toaster/> shows it in a polite live region. */
import { useSyncExternalStore } from "react";

export interface Toast {
  id: number;
  text: string;
  tone: "ok" | "bad";
}

let items: Toast[] = [];
let seq = 0;
const listeners = new Set<() => void>();
const EMPTY: Toast[] = [];

function emit() {
  listeners.forEach((l) => l());
}

export function toast(text: string, tone: Toast["tone"] = "ok", ms = 3500) {
  const id = ++seq;
  items = [...items, { id, text, tone }].slice(-3);
  emit();
  setTimeout(() => dismiss(id), ms);
}

export function dismiss(id: number) {
  items = items.filter((t) => t.id !== id);
  emit();
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => items,
    () => EMPTY,
  );
}
