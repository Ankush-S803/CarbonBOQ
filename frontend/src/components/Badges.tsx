import { confidenceLevel } from "@/lib/labels";
import type { FactorStatus } from "@/lib/types";

const CONF_STYLE = {
  high: { cls: "text-ok", label: "High" },
  medium: { cls: "text-warn", label: "Check" },
  low: { cls: "text-bad bg-bad-wash", label: "Low" },
  none: { cls: "text-bad bg-bad-wash", label: "No match" },
} as const;

export function ConfidenceBadge({
  confidence,
  matched,
}: {
  confidence: number;
  matched: boolean;
}) {
  const level = confidenceLevel(confidence, matched);
  const s = CONF_STYLE[level];
  return (
    <span
      className={`badge ${s.cls}`}
      title={`Match confidence ${(confidence * 100).toFixed(0)}%`}
    >
      {s.label}
      {matched && (
        <span className="tnum"> {(confidence * 100).toFixed(0)}</span>
      )}
    </span>
  );
}

export function FactorBadge({ status }: { status: FactorStatus | null }) {
  if (status === "needs_verification")
    return (
      <span
        className="badge text-warn"
        title="Factor value still needs verification against its source"
      >
        verify
      </span>
    );
  if (status === "cited")
    return (
      <span
        className="badge text-ok"
        title="Factor cited from the named source"
      >
        cited
      </span>
    );
  return null;
}
