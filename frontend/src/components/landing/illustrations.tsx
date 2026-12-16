/** Line drawings for the landing page. Decorative: each sits beside text that says the same. */

const svg = {
  viewBox: "0 0 160 110",
  className: "h-auto w-full",
  "aria-hidden": true,
  fill: "none",
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function Factory() {
  return (
    <svg {...svg}>
      <path d="M8 96 H152" className="stroke-ink" strokeWidth="1.5" />
      <path
        d="M18 96 V58 L46 42 V58 L74 42 V58 L102 42 V96 Z"
        className="fill-accent-wash stroke-a1a3"
        strokeWidth="1.6"
      />
      <path
        d="M110 96 V30 H124 V96"
        className="fill-paper-3 stroke-ink"
        strokeWidth="1.4"
      />
      <path
        d="M128 96 V44 H140 V96"
        className="fill-paper-3 stroke-ink"
        strokeWidth="1.4"
      />
      <path
        d="M117 24 c-6 -6 4 -10 -2 -16 M134 38 c-6 -6 4 -10 -2 -16"
        className="stroke-ink-3"
        strokeWidth="1.4"
      />
      <path
        d="M30 72 h10 v10 h-10z M56 72 h10 v10 h-10z M82 72 h10 v10 h-10z"
        className="stroke-a1a3"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function Truck() {
  return (
    <svg {...svg}>
      <path d="M4 92 H156" className="stroke-ink" strokeWidth="1.5" />
      <path
        d="M4 100 H40 M60 100 H100 M120 100 H156"
        className="stroke-rule-strong"
        strokeWidth="1.2"
        strokeDasharray="6 6"
      />
      <path
        d="M14 46 H96 V82 H14 Z"
        className="fill-paper-3 stroke-a4"
        strokeWidth="1.6"
      />
      <path
        d="M22 56 H88 M22 64 H88 M22 72 H88"
        className="stroke-a4"
        strokeWidth="1"
        opacity={0.6}
      />
      <path
        d="M96 58 H124 L138 70 V82 H96 Z"
        className="fill-sheet stroke-a4"
        strokeWidth="1.6"
      />
      <path
        d="M104 62 H122 L130 70 H104 Z"
        className="stroke-a4"
        strokeWidth="1.2"
      />
      <circle
        cx="34"
        cy="84"
        r="8"
        className="fill-paper stroke-ink"
        strokeWidth="1.6"
      />
      <circle
        cx="78"
        cy="84"
        r="8"
        className="fill-paper stroke-ink"
        strokeWidth="1.6"
      />
      <circle
        cx="122"
        cy="84"
        r="8"
        className="fill-paper stroke-ink"
        strokeWidth="1.6"
      />
      <path
        d="M140 76 h10 M144 70 h8"
        className="stroke-ink-3"
        strokeWidth="1.2"
      />
    </svg>
  );
}

export function Crane() {
  return (
    <svg {...svg}>
      <path d="M4 98 H156" className="stroke-ink" strokeWidth="1.5" />
      <path d="M40 98 V18 M48 98 V18" className="stroke-a5" strokeWidth="1.6" />
      <path
        d="M40 26 L48 34 M48 34 L40 42 M40 42 L48 50 M48 50 L40 58 M40 58 L48 66 M48 66 L40 74 M40 74 L48 82 M48 82 L40 90"
        className="stroke-a5"
        strokeWidth="1"
      />
      <path
        d="M20 18 H140 M20 24 H140"
        className="stroke-a5"
        strokeWidth="1.6"
      />
      <path
        d="M44 6 L20 18 M44 6 L140 18"
        className="stroke-a5"
        strokeWidth="1"
      />
      <path d="M118 24 V54" className="stroke-ink" strokeWidth="1" />
      <path
        d="M108 54 H128 V66 H108 Z"
        className="fill-paper-3 stroke-ink"
        strokeWidth="1.2"
      />
      <path
        d="M20 24 V34 H32 V24"
        className="fill-paper-3 stroke-ink"
        strokeWidth="1.2"
      />
      <path
        d="M84 98 V72 H136 V98"
        className="fill-accent-wash stroke-ink"
        strokeWidth="1.2"
      />
      <path
        d="M84 85 H136 M110 72 V98"
        className="stroke-ink-3"
        strokeWidth="0.8"
      />
      <path
        d="M140 98 l6 -10 l6 10"
        className="fill-paper-3 stroke-ink-3"
        strokeWidth="1"
      />
    </svg>
  );
}

const small = { ...svg, viewBox: "0 0 120 90" };

export function SheetDrawing() {
  return (
    <svg {...small}>
      <path
        d="M24 8 H82 L96 22 V82 H24 Z"
        className="fill-sheet stroke-ink"
        strokeWidth="1.4"
      />
      <path d="M82 8 V22 H96" className="stroke-ink" strokeWidth="1.2" />
      <path
        d="M24 32 H96 M24 44 H96 M24 56 H96 M24 68 H96 M48 32 V82 M78 32 V82"
        className="stroke-rule-strong"
        strokeWidth="0.9"
      />
      <path
        d="M30 38 H44 M30 50 H42 M30 62 H44 M54 38 H72 M54 50 H70 M54 62 H74"
        className="stroke-ink-3"
        strokeWidth="1.4"
      />
      <path
        d="M8 54 L20 54 M14 48 L20 54 L14 60"
        className="stroke-accent"
        strokeWidth="1.6"
      />
    </svg>
  );
}

export function MatchDrawing() {
  return (
    <svg {...small}>
      <rect
        x="6"
        y="18"
        width="44"
        height="14"
        rx="2"
        className="fill-sheet stroke-ink-3"
        strokeWidth="1.1"
      />
      <rect
        x="6"
        y="40"
        width="44"
        height="14"
        rx="2"
        className="fill-sheet stroke-ink-3"
        strokeWidth="1.1"
      />
      <rect
        x="6"
        y="62"
        width="44"
        height="14"
        rx="2"
        className="fill-warn-wash stroke-warn"
        strokeWidth="1.1"
      />
      <rect
        x="72"
        y="18"
        width="42"
        height="14"
        rx="2"
        className="fill-paper-3 stroke-ink"
        strokeWidth="1.1"
      />
      <rect
        x="72"
        y="40"
        width="42"
        height="14"
        rx="2"
        className="fill-paper-3 stroke-ink"
        strokeWidth="1.1"
      />
      <rect
        x="72"
        y="62"
        width="42"
        height="14"
        rx="2"
        className="fill-paper-3 stroke-ink"
        strokeWidth="1.1"
      />
      <path
        d="M50 25 C60 25 62 25 72 25 M50 47 C62 47 60 69 72 69"
        className="stroke-ink"
        strokeWidth="1.3"
      />
      <path
        d="M50 69 C58 69 62 50 72 47"
        className="stroke-warn"
        strokeWidth="1.3"
        strokeDasharray="3 3"
      />
      <circle
        cx="61"
        cy="58"
        r="6"
        className="fill-warn-wash stroke-warn"
        strokeWidth="1.1"
      />
      <path
        d="M61 55 V58.5 M61 61 V61.2"
        className="stroke-warn"
        strokeWidth="1.5"
      />
    </svg>
  );
}

export function ChartDrawing() {
  return (
    <svg {...small}>
      <path
        d="M14 80 H110 M14 80 V10"
        className="stroke-ink"
        strokeWidth="1.3"
      />
      <rect x="22" y="22" width="16" height="58" className="fill-a1a3" />
      <rect x="22" y="14" width="16" height="8" className="fill-a4" />
      <rect x="22" y="8" width="16" height="6" className="fill-a5" />
      <rect x="46" y="42" width="16" height="38" className="fill-a1a3" />
      <rect x="46" y="36" width="16" height="6" className="fill-a4" />
      <rect x="46" y="32" width="16" height="4" className="fill-a5" />
      <rect x="70" y="56" width="16" height="24" className="fill-a1a3" />
      <rect x="70" y="52" width="16" height="4" className="fill-a4" />
      <rect x="94" y="66" width="12" height="14" className="fill-a1a3" />
    </svg>
  );
}

export function ReportDrawing() {
  return (
    <svg {...small}>
      <path
        d="M30 6 H86 V84 H30 Z"
        className="fill-sheet stroke-ink"
        strokeWidth="1.4"
      />
      <path d="M38 16 H70" className="stroke-ink" strokeWidth="2.2" />
      <path
        d="M38 26 H78 M38 32 H74"
        className="stroke-ink-3"
        strokeWidth="1.1"
      />
      <rect x="38" y="40" width="40" height="5" className="fill-a1a3" />
      <rect
        x="38"
        y="48"
        width="26"
        height="5"
        className="fill-a1a3"
        opacity={0.7}
      />
      <rect x="38" y="56" width="16" height="5" className="fill-saved" />
      <path
        d="M38 68 H78 M38 74 H66"
        className="stroke-ink-3"
        strokeWidth="1.1"
      />
      <circle
        cx="92"
        cy="70"
        r="13"
        className="fill-saved-wash stroke-saved"
        strokeWidth="1.4"
      />
      <path d="M86 70 l4 4 l8 -8" className="stroke-saved" strokeWidth="1.8" />
    </svg>
  );
}
