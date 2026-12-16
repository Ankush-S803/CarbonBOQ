"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Label,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { SERIES_1, SERIES_2 } from "@/lib/labels";
import type { GroupTotal } from "@/lib/types";

import {
  AXIS,
  AXIS_STROKE,
  CarbonTooltip,
  GRID,
  LegendKey,
  SURFACE,
} from "./common";

/** Baseline vs with-swaps, per element, on one shared axis. */
export function ScenarioChart({
  baseline,
  scenario,
}: {
  baseline: GroupTotal[];
  scenario: GroupTotal[];
}) {
  const after = new Map(scenario.map((g) => [g.key, g.total]));
  const data = baseline.map((g) => ({
    name: g.label,
    baseline: g.total,
    swapped: after.get(g.key) ?? 0,
  }));
  return (
    <figure>
      <LegendKey
        items={[
          { label: "Baseline (as in BOQ)", color: SERIES_1 },
          { label: "With applied swaps", color: SERIES_2 },
        ]}
      />
      <div style={{ height: 48 + data.length * 46 }} className="mt-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 16, bottom: 28, left: 8 }}
            barGap={2}
          >
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis
              type="number"
              tick={AXIS}
              stroke={AXIS_STROKE}
              tickFormatter={(v: number) => (v / 1000).toLocaleString("en-IN")}
            >
              <Label
                value="A1–A5 (tCO₂e)"
                position="bottom"
                offset={8}
                style={AXIS}
              />
            </XAxis>
            <YAxis
              type="category"
              dataKey="name"
              width={170}
              tick={AXIS}
              stroke={AXIS_STROKE}
            />
            <Tooltip
              content={<CarbonTooltip />}
              cursor={{ fill: "var(--paper-2)" }}
            />
            <Bar
              dataKey="baseline"
              name="Baseline"
              fill={SERIES_1}
              barSize={12}
              radius={[0, 4, 4, 0]}
              stroke={SURFACE}
              strokeWidth={1}
              isAnimationActive={false}
            />
            <Bar
              dataKey="swapped"
              name="With swaps"
              fill={SERIES_2}
              barSize={12}
              radius={[0, 4, 4, 0]}
              stroke={SURFACE}
              strokeWidth={1}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
