"use client";

import { useEffect, useId, useRef } from "react";
import type { Scene } from "@/lib/orders/tracking";

/*
 * The "map" on the tracking page: an illustration in the shop's colours, not a live map. Our shop on one
 * side, the customer's home on the other, a road between, and a rider on a motorbike whose place on the road
 * shows how far along the order is. There is no GPS, and the page says so in words next to it.
 *
 * Two drawings: a wide one, and a tall one for phones so the scene isn't tiny.
 */

type Layout = {
  viewBox: string;
  road: string;
  shop: [number, number];
  home: [number, number];
  blocks: [number, number, number, number][];
  park: [number, number, number, number];
  water: string;
  /** Tilt the rider with the road. The tall road doubles back, where tilting would turn the rider upside down. */
  tilt: boolean;
};

const WIDE: Layout = {
  viewBox: "0 0 660 270",
  road: "M78 190 C 150 192, 168 112, 250 110 S 360 150, 420 138 S 520 84, 590 86",
  shop: [78, 190],
  home: [590, 86],
  blocks: [
    [18, 20, 120, 70],
    [160, 16, 90, 56],
    [300, 168, 120, 78],
    [440, 196, 88, 56],
    [560, 150, 84, 100],
    [330, 18, 110, 48],
  ],
  park: [176, 168, 96, 78],
  water: "M455 0 C 470 40, 500 60, 560 62 S 660 40, 660 40 V0Z",
  tilt: true,
};

const TALL: Layout = {
  viewBox: "0 0 360 420",
  road: "M78 360 C 78 300, 262 318, 262 250 S 96 200, 100 146 S 210 82, 286 84",
  shop: [78, 360],
  home: [286, 84],
  blocks: [
    [16, 16, 120, 70],
    [150, 160, 90, 50],
    [16, 210, 60, 90],
    [292, 280, 56, 120],
    [170, 360, 110, 46],
  ],
  park: [204, 18, 64, 48],
  water: "M0 0 H120 C 90 10, 60 30, 0 40Z",
  tilt: false,
};

/** Where the rider starts and stops on the road (0 = shop, 1 = home) and how long the drive takes. */
const RIDE: Record<Scene, { from: number; to: number; dur: number; parked?: boolean } | null> = {
  waiting: null,
  packing: { from: 0.14, to: 0.14, dur: 0.1, parked: true },
  riding: { from: 0, to: 0.52, dur: 2.4 },
  delivered: { from: 0.52, to: 0.9, dur: 2 },
  closed: null,
};

export function DeliveryScene({
  scene,
  label,
}: {
  scene: Scene;
  label: string;
}) {
  return (
    <div className="overflow-hidden rounded-2xl bg-[#eef1ec]">
      {/* Keyed by scene so the drive plays again when the status changes. */}
      <Drawing
        key={`wide-${scene}`}
        layout={WIDE}
        scene={scene}
        label={label}
        className="hidden sm:block"
      />
      <Drawing
        key={`tall-${scene}`}
        layout={TALL}
        scene={scene}
        label={label}
        className="sm:hidden"
      />
    </div>
  );
}

function Drawing({
  layout,
  scene,
  label,
  className,
}: {
  layout: Layout;
  scene: Scene;
  label: string;
  className: string;
}) {
  const id = useId().replace(/:/g, "");
  const svg = useRef<SVGSVGElement>(null);
  const ride = RIDE[scene];
  const done = scene === "delivered" ? 100 : scene === "riding" ? 52 : 0;
  const quiet = scene === "closed";

  // Less motion asked for: jump straight to where the rider ends up and hold everything still.
  useEffect(() => {
    const el = svg.current;
    if (!el || !window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    el.setCurrentTime(10);
    el.pauseAnimations();
  }, [scene]);

  const [sx, sy] = layout.shop;
  const [hx, hy] = layout.home;

  return (
    <svg
      ref={svg}
      viewBox={layout.viewBox}
      role="img"
      aria-label={label}
      className={`h-auto w-full ${className}`}
    >
      <defs>
        <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow
            dx="0"
            dy="2"
            stdDeviation="2.5"
            floodColor="#0e1d38"
            floodOpacity="0.18"
          />
        </filter>
        <pattern
          id={`${id}-grid`}
          width="22"
          height="22"
          patternUnits="userSpaceOnUse"
        >
          <path d="M22 0H0V22" fill="none" stroke="#e2e6df" strokeWidth="1" />
        </pattern>
      </defs>

      <g opacity={quiet ? 0.55 : 1}>
        <rect width="100%" height="100%" fill={`url(#${id}-grid)`} />
        <g className="fill-paper" opacity="0.9">
          {layout.blocks.map(([x, y, w, h]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="12" />
          ))}
        </g>
        <rect
          x={layout.park[0]}
          y={layout.park[1]}
          width={layout.park[2]}
          height={layout.park[3]}
          rx="22"
          className="fill-leaf-tint"
        />
        <path d={layout.water} className="fill-enamel-tint" />

        {/* The road, its moving centre line, and the part already travelled. */}
        <path
          id={`${id}-road`}
          d={layout.road}
          fill="none"
          stroke="#fff"
          strokeWidth="22"
          strokeLinecap="round"
        />
        <path
          d={layout.road}
          fill="none"
          stroke="#d7d3cb"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="2 10"
          className={scene === "riding" ? "scene-road" : undefined}
        />
        {done > 0 ? (
          <path
            d={layout.road}
            fill="none"
            className="stroke-enamel"
            strokeWidth="4"
            strokeLinecap="round"
            pathLength="100"
            strokeDasharray={`${done} 100`}
          >
            <animate
              attributeName="stroke-dasharray"
              values={`${scene === "delivered" ? 52 : 0} 100;${done} 100`}
              dur={`${ride?.dur ?? 1}s`}
              fill="freeze"
              calcMode="spline"
              keyTimes="0;1"
              keySplines="0.22 1 0.36 1"
            />
          </path>
        ) : null}

        <Shop
          x={sx}
          y={sy}
          filter={`url(#${id}-soft)`}
          waiting={scene === "waiting"}
        />
        <Home
          x={hx}
          y={hy}
          filter={`url(#${id}-soft)`}
          ping={scene === "riding"}
          delivered={scene === "delivered"}
        />

        {ride ? (
          <g>
            <Rider
              filter={`url(#${id}-soft)`}
              moving={scene === "riding" || scene === "delivered"}
              packing={scene === "packing"}
            />
            <animateMotion
              dur={`${ride.dur}s`}
              fill="freeze"
              rotate={layout.tilt && !ride.parked ? "auto" : "0"}
              keyPoints={`${ride.from};${ride.to}`}
              keyTimes="0;1"
              calcMode="spline"
              keySplines="0.22 1 0.36 1"
            >
              <mpath href={`#${id}-road`} />
            </animateMotion>
          </g>
        ) : null}
      </g>
    </svg>
  );
}

function Shop({
  x,
  y,
  filter,
  waiting,
}: {
  x: number;
  y: number;
  filter: string;
  waiting: boolean;
}) {
  return (
    <g transform={`translate(${x - 30} ${y - 40})`}>
      <g filter={filter}>
        <rect
          x="0"
          y="14"
          width="60"
          height="44"
          rx="8"
          className="fill-paper"
        />
        <path d="M-4 16 L4 0 H56 L64 16 Z" className="fill-brass" />
        <path
          d="M4 16 q6 8 12 0 q6 8 12 0 q6 8 12 0 q6 8 12 0 q6 8 12 0"
          fill="none"
          stroke="#fff"
          strokeWidth="2"
        />
        <rect
          x="22"
          y="34"
          width="16"
          height="24"
          rx="3"
          className="fill-enamel"
        />
      </g>
      {waiting ? (
        // A small clock: the order is saved and waiting for payment.
        <g transform="translate(60 4)">
          <circle
            r="11"
            className="fill-paper stroke-brass"
            strokeWidth="2.5"
          />
          <path
            d="M0 -5 V0 L4 3"
            fill="none"
            className="stroke-brass-deep"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      ) : null}
      <text
        x="30"
        y="78"
        textAnchor="middle"
        fontSize="12"
        fontWeight="700"
        className="fill-ink-muted"
      >
        Our shop
      </text>
    </g>
  );
}

function Home({
  x,
  y,
  filter,
  ping,
  delivered,
}: {
  x: number;
  y: number;
  filter: string;
  ping: boolean;
  delivered: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {ping ? (
        <circle r="18" className="scene-ping fill-enamel" opacity="0.25" />
      ) : null}
      <g transform="translate(-22 -48)" filter={filter}>
        <path d="M22 0 L46 20 V44 H-2 V20 Z" className="fill-paper" />
        <path
          d="M-6 22 L22 -2 L50 22"
          fill="none"
          className="stroke-enamel"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x="16"
          y="26"
          width="12"
          height="18"
          rx="2"
          className="fill-brass"
        />
      </g>
      {delivered ? (
        <g transform="translate(22 -50)">
          <g className="scene-pop">
            <circle r="12" className="fill-leaf" />
            <path
              d="M-5 0 L-1 4 L6 -4"
              fill="none"
              stroke="#fff"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </g>
      ) : null}
      <text
        y="22"
        textAnchor="middle"
        fontSize="12"
        fontWeight="700"
        className="fill-ink-muted"
      >
        You
      </text>
    </g>
  );
}

function Rider({
  filter,
  moving,
  packing,
}: {
  filter: string;
  moving: boolean;
  packing: boolean;
}) {
  return (
    // Animated groups never carry a transform attribute themselves: a CSS animation would replace it.
    <g filter={filter} transform="scale(1.45)">
      <g className={moving ? "scene-bob" : undefined}>
        <g transform="translate(-20 -30)">
          <circle
            className={moving ? "scene-wheel" : undefined}
            cx="8"
            cy="24"
            r="6.5"
            fill="#16181d"
          />
          <circle cx="8" cy="24" r="2.4" fill="#fff" />
          <circle
            className={moving ? "scene-wheel" : undefined}
            cx="32"
            cy="24"
            r="6.5"
            fill="#16181d"
          />
          <circle cx="32" cy="24" r="2.4" fill="#fff" />
          <path
            d="M6 22 L14 14 H28 L36 22"
            fill="none"
            className="stroke-navy"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g className={packing ? "scene-pack" : undefined}>
            <rect
              x="1"
              y="4"
              width="13"
              height="11"
              rx="2.5"
              className="fill-brass"
            />
            <path
              d="M3 9 H12"
              className="stroke-brass-deep"
              strokeWidth="1.4"
            />
          </g>
          <path
            d="M18 14 L22 4 L28 8"
            fill="none"
            className="stroke-enamel"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="22" cy="-1" r="5.5" className="fill-navy" />
          <path
            d="M23 -2 h5"
            className="stroke-brass"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M30 9 L34 13"
            stroke="#16181d"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {moving ? (
            <g
              className="scene-speed stroke-enamel"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.5"
            >
              <path d="M-10 6 H-3" />
              <path d="M-14 13 H-5" />
              <path d="M-9 20 H-2" />
            </g>
          ) : null}
        </g>
      </g>
    </g>
  );
}
