/** Number formatting helpers. Indian digit grouping (lakh/crore) for rupees. */

const kgFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** Format kgCO2e: below 10 t show kg, otherwise tonnes with 1 decimal. */
export function formatCarbon(kg: number): string {
  if (!Number.isFinite(kg)) return "—";
  if (Math.abs(kg) < 10_000) return `${kgFmt.format(kg)} kgCO₂e`;
  return `${(kg / 1000).toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} tCO₂e`;
}

/** Tonnes with fixed decimals, no unit. */
export function tonnes(kg: number, digits = 1): string {
  if (!Number.isFinite(kg)) return "—";
  return (kg / 1000).toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatRupees(value: number): string {
  if (!Number.isFinite(value)) return "—";
  const sign = value < 0 ? "−" : "";
  const abs = Math.abs(value);
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)} Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)} L`;
  return `${sign}₹${Math.round(abs).toLocaleString("en-IN")}`;
}

export function formatQty(value: number): string {
  if (!Number.isFinite(value)) return "—";
  return value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function formatPct(fraction: number, digits = 1): string {
  if (!Number.isFinite(fraction)) return "—";
  return `${(fraction * 100).toFixed(digits)}%`;
}
