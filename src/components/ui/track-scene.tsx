import { cn } from "@/lib/cn";

const LANES = 7;
const LANE_WIDTH = 56;
const LENGTH = 1500;
const DEPTH = LANES * LANE_WIDTH;
/** Ground plane in isometric view: lanes run to the upper right and stack toward the lower right. */
const PLANE = "matrix(0.866 -0.5 0.866 0.5 -320 650)";

/**
 * Illustration of an athletics track seen from above at an angle: blue lanes with painted numbers, a start line and
 * a checkered finish line. Pure SVG, a few hundred bytes of markup, no image to download (light on weak connections).
 * It plays the part of the hero picture on the sign-in screens. Decorative, hidden from assistive technology.
 */
export function TrackScene({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 560 760"
      preserveAspectRatio="xMidYMid slice"
      className={cn("pointer-events-none absolute inset-0 size-full", className)}
    >
      <defs>
        <linearGradient id="lane-a" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#1d4a37" />
          <stop offset="1" stopColor="#2a6047" />
        </linearGradient>
        <linearGradient id="lane-b" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#173b2c" />
          <stop offset="1" stopColor="#1f4d39" />
        </linearGradient>
        <radialGradient id="track-glow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ff704d" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ff704d" stopOpacity="0" />
        </radialGradient>
        <pattern id="checker" width="24" height="24" patternUnits="userSpaceOnUse">
          <rect width="24" height="24" fill="#fff" />
          <rect width="12" height="12" fill="#0b1714" />
          <rect x="12" y="12" width="12" height="12" fill="#0b1714" />
        </pattern>
      </defs>

      <circle cx="470" cy="120" r="230" fill="url(#track-glow)" />

      {/* Thickness of the track slab, then the surface. */}
      <g transform={`translate(0 18) ${PLANE}`}>
        <rect width={LENGTH} height={DEPTH} fill="#07120f" />
      </g>
      <g transform={PLANE}>
        {Array.from({ length: LANES }, (_, lane) => (
          <rect
            key={lane}
            y={lane * LANE_WIDTH}
            width={LENGTH}
            height={LANE_WIDTH}
            fill={lane % 2 === 0 ? "url(#lane-a)" : "url(#lane-b)"}
          />
        ))}
        {Array.from({ length: LANES + 1 }, (_, line) => (
          <rect key={line} y={line * LANE_WIDTH - 1.5} width={LENGTH} height="3" fill="#fff" fillOpacity="0.9" />
        ))}
        <rect x="430" width="7" height={DEPTH} fill="#fff" fillOpacity="0.95" />
        <rect x="1130" width="24" height={DEPTH} fill="url(#checker)" />
        {Array.from({ length: LANES }, (_, lane) => (
          <text
            key={lane}
            x="610"
            y={lane * LANE_WIDTH + 41}
            fill="#fff"
            fillOpacity="0.9"
            fontSize="36"
            fontWeight="800"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {lane + 1}
          </text>
        ))}
      </g>
    </svg>
  );
}
