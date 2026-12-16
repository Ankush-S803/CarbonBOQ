import { ImageResponse } from "next/og";

import { serverFetch } from "@/lib/server";
import type { Project, ProjectResult } from "@/lib/types";

export const alt = "Embodied carbon result from CarbonBOQ";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Card for a shared result: the project name and its total, straight from the API. */
export default async function Image({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [project, result] = await Promise.all([
    serverFetch<Project>(`/api/projects/${encodeURIComponent(id)}`),
    serverFetch<ProjectResult>(`/api/projects/${encodeURIComponent(id)}/results`),
  ]);
  const total = result
    ? (result.total_kgco2e / 1000).toLocaleString("en-IN", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })
    : null;
  const s = result?.stages;
  const parts = s ? [s.a1a3, s.a4, s.a5w + s.a5s] : [];
  const sum = parts.reduce((a, b) => a + b, 0) || 1;
  const colors = ["#9c4221", "#2b6cb0", "#a8801a"];
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: "#f5f1e8",
        padding: 72,
        color: "#1b2420",
      }}
    >
      <div style={{ fontSize: 30, color: "#474238", display: "flex" }}>
        Shared result from CarbonBOQ
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 48, maxWidth: 1050 }}>
          {project?.name ?? "Embodied carbon"}
        </div>
        {total && (
          <div
            style={{ display: "flex", alignItems: "baseline", marginTop: 16 }}
          >
            <div style={{ fontSize: 150, fontWeight: 700, letterSpacing: -4 }}>
              {total}
            </div>
            <div style={{ fontSize: 44, marginLeft: 18, color: "#474238" }}>
              tCO₂e, A1–A5
            </div>
          </div>
        )}
      </div>
      <div style={{ display: "flex", width: "100%", height: 28 }}>
        {parts.map((p, i) => (
          <div
            key={i}
            style={{ width: `${(p / sum) * 100}%`, background: colors[i] }}
          />
        ))}
      </div>
    </div>,
    size,
  );
}
