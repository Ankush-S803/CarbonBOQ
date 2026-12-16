"use client";

import type { TooltipContentProps } from "recharts";

import { tonnes } from "@/lib/format";

export const AXIS_STROKE = "var(--ink-3)";
/** Tick and axis-label text: text ink, no stroke. */
export const AXIS = {
  fill: "var(--ink-2)",
  fontSize: 12,
  fontFamily: "var(--font-sans)",
};
export const GRID = "var(--paper-3)";
export const SURFACE = "var(--paper)";

type Payload = {
  name?: string | number;
  value?: number | string;
  color?: string;
};

/** Tooltip in text inks; a colour swatch carries identity. Values in tCO2e. */
export function CarbonTooltip(
  props: Partial<TooltipContentProps<number, string>>,
) {
  const { active, payload, label } = props;
  if (!active || !payload || payload.length === 0) return null;
  const rows = payload as unknown as Payload[];
  const total = rows.reduce((s, p) => s + Number(p.value ?? 0), 0);
  return (
    <div className="border border-ink bg-paper px-3 py-2 text-xs shadow-sm">
      <p className="mb-1 font-semibold text-ink">{label}</p>
      <table className="tnum">
        <tbody>
          {rows.map((p) => (
            <tr key={String(p.name)}>
              <td className="pr-2">
                <span
                  aria-hidden
                  className="mr-1 inline-block h-2 w-2"
                  style={{ background: p.color }}
                />
                {p.name}
              </td>
              <td className="text-right">
                {tonnes(Number(p.value ?? 0), 2)} t
              </td>
            </tr>
          ))}
          {rows.length > 1 && (
            <tr className="border-t border-rule font-semibold">
              <td className="pr-2">Total</td>
              <td className="text-right">{tonnes(total, 2)} t</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export function LegendKey({
  items,
}: {
  items: { label: string; color: string }[];
}) {
  return (
    <ul
      className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2"
      aria-label="Legend"
    >
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="inline-block h-2.5 w-2.5"
            style={{ background: i.color }}
          />
          {i.label}
        </li>
      ))}
    </ul>
  );
}
