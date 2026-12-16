import { confidenceLevel } from "@/lib/labels";

const TONE = {
  high: "bg-ok",
  medium: "bg-warn",
  low: "bg-bad",
  none: "bg-bad",
} as const;
const WORD = {
  high: "High",
  medium: "Check",
  low: "Low",
  none: "No match",
} as const;

/** Five ticks filled to the matcher's confidence, with the level in words and the number. */
export function ConfidenceMeter({
  confidence,
  matched,
  compact = false,
}: {
  confidence: number;
  matched: boolean;
  compact?: boolean;
}) {
  const level = confidenceLevel(confidence, matched);
  const pct = Math.round(confidence * 100);
  const filled = matched ? Math.max(1, Math.round(confidence * 5)) : 0;
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap"
      title={`Match confidence ${pct}%`}
    >
      <span aria-hidden className="flex gap-px">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className={`h-2.5 w-1.5 ${i < filled ? TONE[level] : "bg-paper-3"}`}
          />
        ))}
      </span>
      <span
        className={`text-xs ${level === "high" ? "text-ink-2" : level === "medium" ? "text-warn" : "text-bad"}`}
      >
        {compact ? null : WORD[level]}
        {matched && <span className="tnum"> {pct}%</span>}
        {compact && !matched && WORD.none}
      </span>
    </span>
  );
}
