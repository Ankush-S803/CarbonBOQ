/**
 * The mark: three stacked courses that read both as a building section and as the
 * A1–A3 / A4 / A5 stage bar, standing on a ground line.
 */
export function LogoMark({
  size = 28,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      aria-hidden
      focusable="false"
      className={className}
    >
      <rect
        x="4"
        y="19"
        width="24"
        height="6"
        rx="1"
        fill="var(--stage-a1a3)"
      />
      <rect x="4" y="12" width="15" height="6" rx="1" fill="var(--stage-a4)" />
      <rect x="4" y="5" width="8" height="6" rx="1" fill="var(--stage-a5)" />
      <rect x="2" y="27" width="28" height="1.5" fill="var(--ink)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className="font-serif text-[1.35rem] font-semibold tracking-tight text-ink">
        Carbon
        <span className="font-normal [font-variant-caps:all-small-caps] tracking-[0.03em]">
          BOQ
        </span>
      </span>
    </span>
  );
}
