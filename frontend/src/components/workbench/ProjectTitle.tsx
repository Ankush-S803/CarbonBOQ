"use client";

import { useState } from "react";

/** The project name as a heading that turns into a text field on "Rename". */
export function ProjectTitle({
  name,
  onRename,
}: {
  name: string;
  onRename: (name: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function commit() {
    if (draft === null) return;
    const next = draft.replace(/\s+/g, " ").trim();
    if (!next || next === name) {
      setDraft(null);
      return;
    }
    setSaving(true);
    try {
      await onRename(next);
      setDraft(null);
    } finally {
      setSaving(false);
    }
  }

  if (draft === null) {
    return (
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl" data-testid="project-title">
          {name}
        </h1>
        <button
          type="button"
          className="text-sm text-ink-2 underline"
          onClick={() => setDraft(name)}
        >
          Rename
        </button>
      </div>
    );
  }
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        void commit();
      }}
    >
      <label htmlFor="project-name" className="sr-only">
        Project name
      </label>
      <input
        id="project-name"
        className="field min-w-0 flex-1 font-serif text-2xl sm:max-w-xl"
        value={draft}
        maxLength={200}
        autoFocus
        disabled={saving}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setDraft(null);
        }}
      />
      <button type="submit" className="btn btn-primary" disabled={saving}>
        Save name
      </button>
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() => setDraft(null)}
        disabled={saving}
      >
        Cancel
      </button>
    </form>
  );
}
