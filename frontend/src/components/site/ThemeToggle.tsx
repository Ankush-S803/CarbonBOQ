"use client";

import { useSyncExternalStore } from "react";

export type ThemeChoice = "light" | "dark" | "system";
const KEY = "carbonboq-theme";
const CHOICES: { key: ThemeChoice; label: string }[] = [
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
  { key: "system", label: "System" },
];

export function readTheme(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "light" || v === "dark") return v;
  } catch {
    /* storage blocked */
  }
  return "system";
}

export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  if (choice === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", choice);
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    /* storage blocked: the choice lasts for this page only */
  }
  current = choice;
  listeners.forEach((l) => l());
}

let current: ThemeChoice | null = null;
const listeners = new Set<() => void>();
function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}
function snapshot(): ThemeChoice {
  if (current === null) current = readTheme();
  return current;
}

/** Runs before first paint (inlined in <head>) so the stored theme never flashes. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;

export function ThemeToggle() {
  const choice = useSyncExternalStore(
    subscribe,
    snapshot,
    () => "system" as ThemeChoice,
  );
  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className="flex rounded-[3px] border border-rule p-0.5"
    >
      {CHOICES.map((c) => (
        <button
          key={c.key}
          type="button"
          role="radio"
          aria-checked={choice === c.key}
          onClick={() => {
            applyTheme(c.key);
          }}
          className={`rounded-[2px] px-2 py-0.5 text-xs ${
            choice === c.key ? "bg-ink text-paper" : "text-ink-2 hover:text-ink"
          }`}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
