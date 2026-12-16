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

import { STAGE_COLORS, STAGE_NAMES } from "@/lib/labels";
import type { GroupTotal } from "@/lib/types";

import {
  AXIS,
  AXIS_STROKE,
  CarbonTooltip,
  GRID,
  LegendKey,
  SURFACE,
} from "./common";

export function ElementStageChart({ groups }: { groups: GroupTotal[] }) {
  const data = groups.map((g) => ({
    name: g.label,
    a1a3: g.a1a3,
    a4: g.a4,
    a5: g.a5,
  }));
  const height = 48 + data.length * 34;
  return (
    <figure>
      <LegendKey
        items={(["a1a3", "a4", "a5"] as const).map((k) => ({
          label: STAGE_NAMES[k],
          color: STAGE_COLORS[k],
        }))}
      />
      <div style={{ height }} className="mt-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 16, bottom: 28, left: 8 }}
          >
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis
              type="number"
              tick={AXIS}
              stroke={AXIS_STROKE}
              tickFormatter={(v: number) => (v / 1000).toLocaleString("en-IN")}
            >
              <Label
                value="Embodied carbon (tCO₂e)"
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
            >
              <Label
                value="Element"
                angle={-90}
                position="insideLeft"
                offset={-2}
                style={AXIS}
              />
            </YAxis>
            <Tooltip
              content={<CarbonTooltip />}
              cursor={{ fill: "var(--paper-2)" }}
            />
            {(["a1a3", "a4", "a5"] as const).map((k, i) => (
              <Bar
                key={k}
                dataKey={k}
                name={STAGE_NAMES[k]}
                stackId="stage"
                fill={STAGE_COLORS[k]}
                stroke={SURFACE}
                strokeWidth={2}
                barSize={20}
                radius={i === 2 ? [0, 4, 4, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
