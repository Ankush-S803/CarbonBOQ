"use client";

import { useState } from "react";

import { type RecentProject, useRecentProjects } from "@/lib/recent";

const date = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Projects opened on this device (localStorage). Delete removes them from the server too. */
export function RecentProjects({
  onOpen,
  onDelete,
}: {
  onOpen: (id: string) => void;
  onDelete: (p: RecentProject) => Promise<void>;
}) {
  const recent = useRecentProjects();
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  if (!recent.length) return null;

  return (
    <section
      aria-labelledby="recent-h"
      className="mt-12"
      data-testid="recent-projects"
    >
      <h2 id="recent-h" className="text-lg">
        Recent on this device
      </h2>
      <table className="ledger mt-3 w-full text-sm">
        <thead>
          <tr>
            <th scope="col" className="text-left">
              Project
            </th>
            <th scope="col" className="hidden text-left sm:table-cell">
              Opened
            </th>
            <th scope="col" className="num">
              Total, tCO₂e
            </th>
            <th scope="col" className="num">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {recent.map((p) => (
            <tr key={p.id}>
              <td>
                <span className="block">{p.name}</span>
                <span className="font-mono text-xs text-ink-3">
                  <span className="break-all">{p.filename}</span>, {p.lines}{" "}
                  lines
                </span>
              </td>
              <td className="hidden text-ink-2 sm:table-cell">
                {date.format(new Date(p.created_at))}
              </td>
              <td className="num">
                {p.total_kgco2e === null ? (
                  <span className="text-ink-3">not calculated</span>
                ) : (
                  <>
                    {(p.total_kgco2e / 1000).toLocaleString("en-IN", {
                      maximumFractionDigits: 1,
                      minimumFractionDigits: 1,
                    })}
                  </>
                )}
              </td>
              <td className="num">
                {confirming === p.id ? (
                  <span className="inline-flex flex-wrap items-center justify-end gap-2">
                    <span className="text-xs text-ink-2">
                      Delete from the server?
                    </span>
                    <button
                      type="button"
                      className="btn"
                      disabled={deleting === p.id}
                      onClick={async () => {
                        setDeleting(p.id);
                        try {
                          await onDelete(p);
                        } finally {
                          setDeleting(null);
                          setConfirming(null);
                        }
                      }}
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      className="btn btn-quiet"
                      onClick={() => setConfirming(null)}
                    >
                      Keep
                    </button>
                  </span>
                ) : (
                  <span className="inline-flex flex-col items-end gap-1 sm:flex-row sm:gap-2">
                    <button
                      type="button"
                      className="btn"
                      onClick={() => onOpen(p.id)}
                      aria-label={`Open ${p.name}`}
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      className="btn btn-quiet"
                      onClick={() => setConfirming(p.id)}
                      aria-label={`Delete ${p.name}`}
                    >
                      Delete
                    </button>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
