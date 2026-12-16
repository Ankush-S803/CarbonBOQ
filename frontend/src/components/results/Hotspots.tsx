"use client";

import { useMemo, useState } from "react";

import { formatPct, tonnes } from "@/lib/format";
import { squarify } from "@/lib/treemap";
import type { GroupTotal } from "@/lib/types";
import { useMediaQuery } from "@/lib/useMediaQuery";

const W = 1000;
const H = 420;
const MAX_TILES = 10;

/** Where the carbon sits, by material: a treemap (area = tCO₂e) with a table view. */
export function Hotspots({
  groups,
  total,
}: {
  groups: GroupTotal[];
  total: number;
}) {
  const [tablePicked, setAsTable] = useState(false);
  // Tile labels are too small to read on a phone: the table is the view there.
  const narrow = useMediaQuery("(max-width: 639px)");
  const asTable = tablePicked || narrow;
  const [hover, setHover] = useState<string | null>(null);
  const data = useMemo(() => {
    const sorted = [...groups]
      .filter((g) => g.total > 0)
      .sort((a, b) => b.total - a.total);
    const top = sorted.slice(0, MAX_TILES);
    const rest = sorted.slice(MAX_TILES);
    if (rest.length) {
      const sum = rest.reduce((a, g) => a + g.total, 0);
      top.push({
        key: "__other",
        label: `${rest.length} other materials`,
        a1a3: 0,
        a4: 0,
        a5: 0,
        total: sum,
        share: total ? sum / total : 0,
      });
    }
    return top;
  }, [groups, total]);
  const tiles = useMemo(
    () => squarify(data, (g) => g.total, { x: 0, y: 0, w: W, h: H }),
    [data],
  );
  const lead = data[0];

  return (
    <section aria-labelledby="hot-h">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h3 id="hot-h" className="text-lg">
            Where the carbon is
          </h3>
          {lead && (
            <p className="text-sm text-ink-2">
              {lead.label} alone is {formatPct(lead.share, 0)} of the total; the
              three largest materials make up{" "}
              {formatPct(
                data.slice(0, 3).reduce((a, g) => a + g.share, 0),
                0,
              )}
              .
            </p>
          )}
        </div>
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => setAsTable((v) => !v)}
        >
          {asTable ? "Show as a map" : "Show as a table"}
        </button>
      </div>
      {asTable ? (
        <table className="ledger mt-3" data-testid="hotspot-table">
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col" className="num">
                tCO₂e
              </th>
              <th scope="col" className="num">
                Share
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((g) => (
              <tr key={g.key}>
                <td>{g.label}</td>
                <td className="num">{tonnes(g.total)}</td>
                <td className="num">{formatPct(g.share)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="mt-3">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-auto w-full"
            role="img"
            aria-label={`Treemap of embodied carbon by material. ${data
              .slice(0, 3)
              .map((g) => `${g.label}: ${tonnes(g.total)} t`)
              .join("; ")}.`}
            data-testid="hotspot-map"
          >
            {tiles.map((t) => {
              const g = t.item;
              const big = t.w > 150 && t.h > 64;
              const mid = t.w > 90 && t.h > 40;
              const on = hover === g.key;
              return (
                <g
                  key={g.key}
                  onPointerEnter={() => setHover(g.key)}
                  onPointerLeave={() => setHover(null)}
                >
                  <title>{`${g.label}: ${tonnes(g.total)} tCO₂e, ${formatPct(g.share)}`}</title>
                  <rect
                    x={t.x + 1}
                    y={t.y + 1}
                    width={Math.max(0, t.w - 2)}
                    height={Math.max(0, t.h - 2)}
                    fill={
                      g.key === "__other"
                        ? "var(--paper-2)"
                        : `color-mix(in oklab, var(--stage-a1a3) ${on ? 34 : 18}%, var(--sheet))`
                    }
                    stroke="var(--ink)"
                    strokeWidth={on ? 1.5 : 0.75}
                  />
                  {mid && (
                    <foreignObject
                      x={t.x + 8}
                      y={t.y + 6}
                      width={t.w - 16}
                      height={t.h - 12}
                    >
                      <div className="h-full overflow-hidden leading-tight text-ink">
                        <p className={big ? "text-[15px]" : "text-[12px]"}>
                          {g.label}
                        </p>
                        <p
                          className={`tnum font-serif ${big ? "text-[26px]" : "text-[15px]"}`}
                        >
                          {tonnes(g.total)}
                          <span className="ml-1 font-sans text-[12px] text-ink-2">
                            t, {formatPct(g.share, 0)}
                          </span>
                        </p>
                      </div>
                    </foreignObject>
                  )}
                </g>
              );
            })}
          </svg>
          <p className="mt-1 text-xs text-ink-3">
            Area is proportional to tCO₂e (A1–A5, swaps applied). Hover or
            switch to the table for the small ones.
          </p>
        </div>
      )}
    </section>
  );
}
