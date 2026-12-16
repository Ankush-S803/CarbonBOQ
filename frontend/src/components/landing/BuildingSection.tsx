"use client";

import { type KeyboardEvent, useState } from "react";

/**
 * A section drawing of a G+2 RCC-frame building. Each part is a button: hover, tap or
 * focus it to read where its carbon comes from. Two switches redraw the concrete as GGBS
 * concrete and the walls as AAC blocks. No numbers: the calculator does those.
 */

export type PartId =
  | "footings"
  | "columns-beams"
  | "slabs"
  | "walls"
  | "rebar"
  | "finishes";

type Rect = [x: number, y: number, w: number, h: number];

const COLS = [40, 221, 402]; // column left edges, 18 wide
const SLABS: Rect[] = [
  [28, 50, 410, 12],
  [28, 160, 410, 12],
  [28, 270, 410, 12],
  [28, 380, 410, 10],
];
const BEAMS: Rect[] = [62, 172, 282].flatMap((y) => [
  [58, y, 163, 12] as Rect,
  [239, y, 163, 12] as Rect,
]);
const COLUMNS: Rect[] = COLS.map((x) => [x, 62, 18, 318] as Rect);
const STUBS: Rect[] = COLS.map((x) => [x, 390, 18, 26] as Rect);
const PADS = COLS.map(
  (x) =>
    `M${x - 26} 416 H${x + 44} V428 L${x + 30} 440 H${x - 12} L${x - 26} 428 Z`,
);
// Infill walls below each beam, between columns; plus the roof parapet.
const WALLS: Rect[] = [74, 184, 294].flatMap((y) => [
  [58, y, 163, 82] as Rect,
  [239, y, 163, 82] as Rect,
]);
const PARAPET: Rect[] = [[28, 34, 410, 16]];
const WINDOWS: Rect[] = [
  [100, 96, 70, 44],
  [280, 96, 70, 44],
  [100, 206, 70, 44],
  [280, 206, 70, 44],
  [280, 316, 70, 44],
];
const DOOR: Rect = [112, 316, 44, 60];
const TILES: Rect[] = SLABS.slice(1).map(
  ([x, y]) => [x + 30, y - 4, 350, 4] as Rect,
);

const PARTS: Record<
  PartId,
  { name: string; text: string; ggbs?: string; aac?: string }
> = {
  footings: {
    name: "Footings",
    text: "Footings spread the building's load into the ground. They are reinforced concrete, and most of concrete's carbon comes from making the cement in it: limestone is burned in a kiln to make clinker.",
    ggbs: "With GGBS concrete, half of the cement is replaced by ground slag from steel making, so less clinker has to be burned for the same concrete.",
  },
  "columns-beams": {
    name: "Columns and beams",
    text: "The frame carries every floor down to the footings. It is concrete and steel, both made in kilns and furnaces before they reach site. That factory stage is A1–A3, usually the largest part of a building's embodied carbon.",
    ggbs: "With GGBS concrete, the frame keeps its grade while half of the cement is replaced by slag from steel making.",
  },
  slabs: {
    name: "Floor and roof slabs",
    text: "Slabs are the largest volume of concrete in a frame like this. Small changes to the mix add up across every floor.",
    ggbs: "With GGBS concrete, every slab uses less cement clinker. CarbonBOQ recalculates the whole building and the change in supply cost.",
  },
  walls: {
    name: "Brick walls",
    text: "Infill walls of fired clay brick. Each brick is fired in a kiln, and bricks are heavy, so carrying them to site (A4) adds more.",
    aac: "With AAC blocks, the walls are autoclaved aerated concrete: large, light blocks cured with steam instead of fired. Lighter walls also mean less to transport.",
  },
  rebar: {
    name: "Reinforcement steel",
    text: "Steel bars inside every column, beam and slab. Steel is carbon-heavy per tonne; bars made from scrap in electric furnaces carry less than bars made from iron ore.",
  },
  finishes: {
    name: "Plaster, screed and tiles",
    text: "Thin layers, but they cover every wall and floor. Cement plaster, screed and ceramic tiles are counted line by line from the BOQ like everything else.",
  },
};

const ORDER: PartId[] = [
  "footings",
  "columns-beams",
  "slabs",
  "walls",
  "rebar",
  "finishes",
];

function Rects({ rects, fill }: { rects: Rect[]; fill: string }) {
  return (
    <>
      {rects.map(([x, y, w, h], i) => (
        <rect key={i} x={x} y={y} width={w} height={h} fill={fill} />
      ))}
    </>
  );
}

/** Patterned shape with an alternative pattern that fades in when `alt` is on. */
function Layer({
  rects = [],
  paths = [],
  base,
  alt,
  on = false,
}: {
  rects?: Rect[];
  paths?: string[];
  base: string;
  alt?: string;
  on?: boolean;
}) {
  const draw = (fill: string) => (
    <>
      <Rects rects={rects} fill={fill} />
      {paths.map((d, i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </>
  );
  return (
    <>
      <g className="stroke-ink" strokeWidth={1.2}>
        {draw(base)}
      </g>
      {alt && (
        <g
          className="stroke-saved transition-opacity duration-300 motion-reduce:transition-none"
          strokeWidth={1.4}
          opacity={on ? 1 : 0}
        >
          {draw(alt)}
        </g>
      )}
    </>
  );
}

export function BuildingSection() {
  const [active, setActive] = useState<PartId | null>(null);
  const [hover, setHover] = useState<PartId | null>(null);
  const [ggbs, setGgbs] = useState(false);
  const [aac, setAac] = useState(false);

  const shown = hover ?? active;

  function part(id: PartId) {
    const selected = active === id;
    return {
      role: "button" as const,
      tabIndex: 0,
      "aria-pressed": selected,
      "aria-label": PARTS[id].name,
      "data-part": id,
      className: `part cursor-pointer outline-none ${selected ? "is-active" : ""}`,
      onClick: () => setActive(selected ? null : id),
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setActive(selected ? null : id);
        }
      },
      onMouseEnter: () => setHover(id),
      onMouseLeave: () => setHover(null),
      onFocus: () => setHover(id),
      onBlur: () => setHover(null),
    };
  }

  const info = shown ? PARTS[shown] : null;
  const extra = info
    ? [ggbs ? info.ggbs : undefined, aac ? info.aac : undefined].filter(Boolean)
    : [];

  return (
    <figure className="building" data-testid="building">
      <svg
        viewBox="0 0 600 470"
        className="h-auto w-full select-none"
        aria-labelledby="building-title"
        role="group"
      >
        <title id="building-title">
          Section through a three-storey concrete-frame building. Each part can
          be selected.
        </title>
        <defs>
          <pattern
            id="p-concrete"
            width="14"
            height="14"
            patternUnits="userSpaceOnUse"
          >
            <rect width="14" height="14" className="fill-paper-3" />
            <circle cx="3" cy="4" r="0.9" className="fill-ink-3" />
            <circle cx="10" cy="9" r="0.7" className="fill-ink-3" />
            <path d="M6 12 l2 -1.5 l1 2 z" className="fill-ink-3" />
          </pattern>
          <pattern
            id="p-ggbs"
            width="14"
            height="14"
            patternUnits="userSpaceOnUse"
          >
            <rect width="14" height="14" className="fill-saved-wash" />
            <circle cx="3" cy="4" r="0.9" className="fill-saved" />
            <circle cx="10" cy="9" r="0.7" className="fill-saved" />
            <path d="M6 12 l2 -1.5 l1 2 z" className="fill-saved" />
          </pattern>
          <pattern
            id="p-brick"
            width="20"
            height="10"
            patternUnits="userSpaceOnUse"
          >
            <rect width="20" height="10" className="fill-accent-wash" />
            <path
              d="M0 0.5 H20 M0 5.5 H20 M10 0.5 V5.5 M0 5.5 V10 M20 5.5 V10"
              className="stroke-a1a3"
              strokeWidth="0.8"
              fill="none"
            />
          </pattern>
          <pattern
            id="p-aac"
            width="40"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <rect width="40" height="20" className="fill-saved-wash" />
            <path
              d="M0 0.5 H40 M0 10.5 H40 M20 0.5 V10.5 M0 10.5 V20 M40 10.5 V20"
              className="stroke-saved"
              strokeWidth="0.8"
              fill="none"
            />
            <circle cx="8" cy="5" r="0.8" className="fill-saved" />
            <circle cx="30" cy="15" r="0.8" className="fill-saved" />
          </pattern>
          <pattern
            id="p-soil"
            width="12"
            height="12"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="12" height="12" className="fill-paper-2" />
            <path
              d="M0 0 V12"
              className="stroke-rule-strong"
              strokeWidth="0.8"
            />
          </pattern>
        </defs>

        {/* Ground */}
        <rect x="0" y="390" width="460" height="70" fill="url(#p-soil)" />
        <path d="M0 390 H460" className="stroke-ink" strokeWidth="1.5" />

        {/* Walls (drawn first: the frame sits over them) */}
        <g {...part("walls")}>
          <Layer
            rects={[...WALLS, ...PARAPET]}
            base="url(#p-brick)"
            alt="url(#p-aac)"
            on={aac}
          />
          <g className="stroke-ink" strokeWidth={1}>
            <Rects rects={WINDOWS} fill="var(--sheet)" />
            <rect
              x={DOOR[0]}
              y={DOOR[1]}
              width={DOOR[2]}
              height={DOOR[3]}
              fill="var(--sheet)"
            />
          </g>
          {WINDOWS.map(([x, y, w, h], i) => (
            <path
              key={i}
              d={`M${x + w / 2} ${y} V${y + h} M${x} ${y + h / 2} H${x + w}`}
              className="stroke-ink-3"
              strokeWidth={0.8}
            />
          ))}
          <Tint rects={[...WALLS, ...PARAPET]} />
        </g>

        <g {...part("footings")}>
          <Layer
            rects={STUBS}
            paths={PADS}
            base="url(#p-concrete)"
            alt="url(#p-ggbs)"
            on={ggbs}
          />
          <Tint rects={STUBS} paths={PADS} />
        </g>

        <g {...part("columns-beams")}>
          <Layer
            rects={[...COLUMNS, ...BEAMS]}
            base="url(#p-concrete)"
            alt="url(#p-ggbs)"
            on={ggbs}
          />
          <Tint rects={[...COLUMNS, ...BEAMS]} />
        </g>

        <g {...part("slabs")}>
          <Layer
            rects={SLABS}
            base="url(#p-concrete)"
            alt="url(#p-ggbs)"
            on={ggbs}
          />
          <Tint rects={SLABS} />
        </g>

        <g {...part("finishes")}>
          <g className="fill-a5 stroke-ink" strokeWidth={0.6}>
            {TILES.map(([x, y, w, h], i) => (
              <rect key={i} x={x} y={y} width={w} height={h} />
            ))}
          </g>
          {/* Wall build-up detail */}
          <path
            d="M420 330 L466 306"
            className="stroke-ink-3"
            strokeDasharray="3 3"
          />
          <circle
            cx="520"
            cy="300"
            r="56"
            className="fill-sheet stroke-ink"
            strokeWidth={1.2}
          />
          <clipPath id="clip-finish">
            <circle cx="520" cy="300" r="55" />
          </clipPath>
          <g clipPath="url(#clip-finish)">
            <rect
              x="464"
              y="244"
              width="34"
              height="112"
              className="fill-paper-2"
            />
            <rect
              x="498"
              y="244"
              width="8"
              height="112"
              className="fill-a5"
              opacity={0.55}
            />
            <rect
              x="506"
              y="244"
              width="40"
              height="112"
              fill={aac ? "url(#p-aac)" : "url(#p-brick)"}
            />
            <rect
              x="546"
              y="244"
              width="8"
              height="112"
              className="fill-a5"
              opacity={0.55}
            />
            <rect
              x="554"
              y="244"
              width="3"
              height="112"
              className="fill-accent"
            />
            <rect
              x="557"
              y="244"
              width="30"
              height="112"
              className="fill-paper-2"
            />
          </g>
          <Tint circles={[[520, 300, 56]]} />
        </g>

        <g {...part("rebar")}>
          <path
            d="M420 120 L466 130"
            className="stroke-ink-3"
            strokeDasharray="3 3"
          />
          <circle
            cx="520"
            cy="130"
            r="56"
            className="fill-sheet stroke-ink"
            strokeWidth={1.2}
          />
          <rect
            x="488"
            y="98"
            width="64"
            height="64"
            fill={ggbs ? "url(#p-ggbs)" : "url(#p-concrete)"}
            className="stroke-ink"
          />
          <rect
            x="496"
            y="106"
            width="48"
            height="48"
            fill="none"
            className="stroke-a4"
            strokeWidth={1.6}
            rx="3"
          />
          {[
            [501, 111],
            [520, 111],
            [539, 111],
            [501, 130],
            [539, 130],
            [501, 149],
            [520, 149],
            [539, 149],
          ].map(([cx, cy], i) => (
            <circle key={i} cx={cx} cy={cy} r="4" className="fill-a4" />
          ))}
          <Tint circles={[[520, 130, 56]]} />
        </g>
        <g aria-hidden="true">
          <text
            x="520"
            y="374"
            textAnchor="middle"
            className="fill-ink-3 text-[13px]"
          >
            Wall build-up
          </text>
          <text
            x="520"
            y="204"
            textAnchor="middle"
            className="fill-ink-3 text-[13px]"
          >
            Column section
          </text>
        </g>
      </svg>

      <p className="text-xs text-ink-3">
        {ggbs ? "Concrete with 50% GGBS." : "Concrete with OPC cement."}{" "}
        {aac ? "Walls of AAC blocks." : "Walls of fired clay brick."} Not to
        scale.
      </p>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
        <Switch label="Use GGBS concrete" on={ggbs} onChange={setGgbs} />
        <Switch label="Use AAC blocks" on={aac} onChange={setAac} />
      </div>

      <figcaption
        aria-live="polite"
        className="mt-4 min-h-[7.5rem] border-l-2 border-accent pl-4"
        data-testid="part-info"
      >
        {info ? (
          <>
            <p className="font-serif text-lg text-ink">{info.name}</p>
            <p className="mt-1 text-sm text-ink-2">{info.text}</p>
            {extra.map((t) => (
              <p key={t} className="mt-2 text-sm text-saved">
                {t}
              </p>
            ))}
          </>
        ) : (
          <>
            <p className="font-serif text-lg text-ink">
              Every part of a building carries carbon.
            </p>
            <p className="mt-1 text-sm text-ink-2">
              Point at, tap or tab to a part of the drawing to see where its
              carbon comes from:{" "}
              {ORDER.map((p) => PARTS[p].name.toLowerCase()).join(", ")}.
            </p>
          </>
        )}
      </figcaption>
    </figure>
  );
}

function Tint({
  rects = [],
  paths = [],
  circles = [],
}: {
  rects?: Rect[];
  paths?: string[];
  circles?: [number, number, number][];
}) {
  return (
    <g className="tint">
      {rects.map(([x, y, w, h], i) => (
        <rect key={`r${i}`} x={x} y={y} width={w} height={h} />
      ))}
      {paths.map((d, i) => (
        <path key={`p${i}`} d={d} />
      ))}
      {circles.map(([cx, cy, r], i) => (
        <circle key={`c${i}`} cx={cx} cy={cy} r={r} />
      ))}
    </g>
  );
}

function Switch({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="group inline-flex items-center gap-2.5 text-sm text-ink"
    >
      <span
        aria-hidden
        className={`relative inline-block h-5 w-9 rounded-full border transition-colors duration-200 motion-reduce:transition-none ${
          on ? "border-saved bg-saved" : "border-rule-strong bg-paper-2"
        }`}
      >
        <span
          className={`absolute top-0.5 h-3.5 w-3.5 rounded-full transition-[left] duration-200 motion-reduce:transition-none ${
            on ? "left-[1.1rem] bg-paper" : "left-0.5 bg-ink-3"
          }`}
        />
      </span>
      {label}
    </button>
  );
}
