import { ImageResponse } from "next/og";

export const alt = "CarbonBOQ: embodied carbon from an Indian construction BOQ";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Site card: the mark, the name and what it does. No numbers, so nothing can go stale. */
export default function OpengraphImage() {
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
      <div style={{ display: "flex", alignItems: "flex-end", gap: 10 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div
            style={{
              width: 54,
              height: 34,
              background: "#a8801a",
              borderRadius: 4,
            }}
          />
          <div
            style={{
              width: 100,
              height: 34,
              background: "#2b6cb0",
              borderRadius: 4,
            }}
          />
          <div
            style={{
              width: 160,
              height: 34,
              background: "#9c4221",
              borderRadius: 4,
            }}
          />
          <div style={{ width: 176, height: 6, background: "#1b2420" }} />
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontSize: 84, fontWeight: 700, letterSpacing: -2 }}>
          CarbonBOQ
        </div>
        <div
          style={{
            fontSize: 36,
            color: "#474238",
            marginTop: 12,
            maxWidth: 960,
          }}
        >
          Find the embodied carbon in an Indian BOQ, and the material swaps that
          cut it, with their cost in rupees.
        </div>
      </div>
      <div style={{ fontSize: 24, color: "#686153" }}>
        EN 15978 modules A1–A5, every factor sourced
      </div>
    </div>,
    size,
  );
}
