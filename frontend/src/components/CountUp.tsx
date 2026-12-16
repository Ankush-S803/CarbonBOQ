"use client";

import { useCountUp } from "@/lib/motion";

/**
 * A number that counts up when it scrolls into view. Screen readers and the no-motion
 * path get the final value; the animated digits are hidden from assistive tech.
 */
export function CountUp({
  value,
  decimals = 0,
  suffix = "",
  testId,
  className,
}: {
  value: number;
  /** Fixed decimals, Indian digit grouping. */
  decimals?: number;
  suffix?: string;
  testId?: string;
  className?: string;
}) {
  const { ref, value: shown } = useCountUp(value);
  const format = (n: number) =>
    `${n.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`;
  return (
    <span className={className}>
      <span ref={ref} aria-hidden data-testid={testId} className="tnum">
        {format(shown)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
