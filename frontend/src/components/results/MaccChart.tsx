"use client";

import { formatRupees, tonnes } from "@/lib/format";
import type { SwapEvaluation } from "@/lib/types";
import { useMediaQuery } from "@/lib/useMediaQuery";

const W = 1000;
const H = 300;
const PAD = { l: 76, r: 16, t: 24, b: 40 };

function niceStep(range: number): number {
  const raw = range / 4;
  const mag = 10 ** Math.floor(Math.log10(raw || 1));
  return [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= raw) ?? raw;
}

/**
 * Marginal abatement cost curve: one bar per swap, width = tCO₂e it saves on its own,
 * height = rupees per tonne saved; cheapest first. Bars below the line save money.
 */
export function MaccChart({ swaps }: { swaps: SwapEvaluation[] }) {
  const narrow = useMediaQuery("(max-width: 639px)");
  const priced = swaps
    .filter((s) => s.inr_per_tco2e !== null && s.saved_kgco2e > 0)
    .sort((a, b) => a.inr_per_tco2e! - b.inr_per_tco2e!);
  const unpriced = swaps.filter(
    (s) => s.inr_per_tco2e === null || s.saved_kgco2e <= 0,
  );
  if (!priced.length) {
    return (
      <p className="text-sm text-ink-2">
        No swap has cost rates on both sides, so there is no cost curve.
      </p>
    );
  }
  if (narrow) {
    return (
      <ol
        className="divide-y divide-rule border-y border-rule text-sm"
        data-testid="macc"
      >
        {priced.map((s) => (
          <li
            key={s.code}
            className="flex items-baseline justify-between gap-3 py-2"
          >
            <span>{s.title}</span>
            <span className="tnum whitespace-nowrap text-right">
              {formatRupees(s.inr_per_tco2e!)}/t
              <span className="block text-xs text-ink-3">
                saves {tonnes(s.saved_kgco2e)} t
              </span>
            </span>
          </li>
        ))}
      </ol>
    );
  }
  const widthT = priced.reduce((a, s) => a + s.saved_kgco2e / 1000, 0);
  // Scale to the swaps that save a visible amount; a sliver with an extreme rate is
  // clipped at the edge and labelled with its value instead of flattening the rest.
  const scaled = priced.filter((s) => s.saved_kgco2e / 1000 >= widthT * 0.03);
  const basis = scaled.length ? scaled : priced;
  const lo = Math.min(0, ...basis.map((s) => s.inr_per_tco2e!));
  const hi = Math.max(0, ...basis.map((s) => s.inr_per_tco2e!));
  const step = niceStep(hi - lo);
  const yMin = Math.floor(lo / step) * step;
  const yMax = Math.ceil(hi / step) * step || step;
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const x = (t: number) => PAD.l + (t / widthT) * iw;
  const y = (v: number) => PAD.t + ((yMax - v) / (yMax - yMin)) * ih;
  const ticks: number[] = [];
  for (let v = yMin; v <= yMax + 1e-9; v += step) ticks.push(v);

  const starts = priced.map((_, i) =>
    priced.slice(0, i).reduce((a, s) => a + s.saved_kgco2e / 1000, 0),
  );
  const bars = priced.map((s, i) => ({
    s,
    x0: x(starts[i]),
    x1: x(starts[i] + s.saved_kgco2e / 1000),
  }));

  return (
    <figure data-testid="macc">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Cost per tonne saved for each swap, cheapest first: ${priced
          .map(
            (s) =>
              `${s.title}, ${formatRupees(s.inr_per_tco2e!)} per tonne, saves ${tonnes(s.saved_kgco2e)} t`,
          )
          .join("; ")}.`}
      >
        {ticks.map((v) => (
          <g key={v}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={y(v)}
              y2={y(v)}
              stroke={v === 0 ? "var(--ink)" : "var(--paper-3)"}
              strokeWidth={v === 0 ? 1.25 : 1}
            />
            <text
              x={PAD.l - 8}
              y={y(v)}
              dy="0.32em"
              textAnchor="end"
              fontSize="13"
              fill="var(--ink-2)"
            >
              {formatRupees(v)}
            </text>
          </g>
        ))}
        {bars.map(({ s, x0, x1 }) => {
          const raw = s.inr_per_tco2e!;
          const v = Math.max(yMin, Math.min(yMax, raw));
          const clipped = v !== raw;
          const top = Math.min(y(v), y(0));
          const h = Math.max(1, Math.abs(y(v) - y(0)));
          return (
            <g key={s.code}>
              <title>{`${s.title}: saves ${tonnes(s.saved_kgco2e)} tCO₂e, ${formatRupees(raw)} per tonne`}</title>
              <rect
                x={x0 + 1}
                y={top}
                width={Math.max(1, x1 - x0 - 2)}
                height={h}
                fill="var(--ink-2)"
                opacity={0.82}
              />
              {clipped && (
                <text
                  x={x1}
                  y={raw > 0 ? y(yMax) - 4 : y(yMin) + 14}
                  textAnchor="end"
                  fontSize="12"
                  fill="var(--ink)"
                >
                  {s.code.replace(/_/g, " ")} {formatRupees(raw)}/t, off the
                  scale
                </text>
              )}
              {!clipped && x1 - x0 > 70 && (
                <text
                  x={(x0 + x1) / 2}
                  y={v < 0 ? top + h + 15 : top - 6}
                  textAnchor="middle"
                  fontSize="12"
                  fill="var(--ink)"
                >
                  {s.code.replace(/_/g, " ")}
                </text>
              )}
            </g>
          );
        })}
        <text x={PAD.l} y={H - 8} fontSize="13" fill="var(--ink-2)">
          0
        </text>
        <text
          x={W - PAD.r}
          y={H - 8}
          textAnchor="end"
          fontSize="13"
          fill="var(--ink-2)"
        >
          {tonnes(widthT * 1000)} tCO₂e saved, each swap on its own
        </text>
      </svg>
      <figcaption className="mt-1 text-xs text-ink-3">
        Bar width is the tonnes a swap saves alone; height is the supply-cost
        change per tonne (indicative rates). Below the line the swap is cheaper.
        Alternatives for the same material (GGBS or fly ash) replace each other,
        so their widths do not add up.
        {unpriced.length > 0 &&
          ` Not shown, no cost rate: ${unpriced.map((s) => s.title).join(", ")}.`}
      </figcaption>
    </figure>
  );
}
