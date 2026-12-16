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

import { SERIES_1 } from "@/lib/labels";
import type { GroupTotal } from "@/lib/types";

import { AXIS, AXIS_STROKE, CarbonTooltip, GRID } from "./common";

export function MaterialChart({ groups, limit = 8 }: { groups: GroupTotal[]; limit?: number }) {
  const top = groups.slice(0, limit);
  const rest = groups.slice(limit).reduce((s, g) => s + g.total, 0);
  const short = (s: string) => (s.length > 30 ? `${s.slice(0, 29).trimEnd()}…` : s);
  const data = top.map((g) => ({ name: short(g.label.split(" (")[0]), total: g.total }));
  if (rest > 0) data.push({ name: `Other (${groups.length - limit} materials)`, total: rest });
  return (
    <div style={{ height: 48 + data.length * 30 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 28, left: 8 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis
            type="number"
            tick={AXIS}
            stroke={AXIS_STROKE}
            tickFormatter={(v: number) => (v / 1000).toLocaleString("en-IN")}
          >
            <Label value="A1–A5 (tCO₂e)" position="bottom" offset={8} style={AXIS} />
          </XAxis>
          <YAxis
            type="category"
            dataKey="name"
            width={190}
            tick={{ ...AXIS, fontSize: 11 }}
            stroke={AXIS_STROKE}
          />
          <Tooltip content={<CarbonTooltip />} cursor={{ fill: "var(--paper-2)" }} />
          <Bar
            dataKey="total"
            name="A1–A5"
            fill={SERIES_1}
            barSize={16}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
