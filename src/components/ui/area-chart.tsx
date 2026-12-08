import { cn } from "@/lib/cn";

const W = 520;
const H = 180;
const PAD = { top: 18, right: 10, bottom: 22, left: 10 };

/**
 * Small area chart in plain SVG (no chart library): a lime curve with a soft fill, dots on each point, the last value
 * in a pill. Decorative for assistive tech: `summary` says the same thing in words.
 */
export function AreaChart({
  points,
  labels,
  summary,
  lastLabel,
  className,
}: {
  points: number[];
  /** First, middle and last axis labels. */
  labels: [string, string, string];
  summary: string;
  lastLabel: string;
  className?: string;
}) {
  const max = Math.max(1, ...points);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const xy = points.map((value, i) => {
    const x = PAD.left + (points.length === 1 ? innerW : (i / (points.length - 1)) * innerW);
    const y = PAD.top + innerH - (value / max) * innerH;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as const;
  });
  const line = xy.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ");
  const area = `${line} L${xy.at(-1)?.[0] ?? W},${PAD.top + innerH} L${xy[0]?.[0] ?? 0},${PAD.top + innerH} Z`;
  const last = xy.at(-1);

  return (
    <figure className={cn("relative", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-lime)" stopOpacity="0.45" />
            <stop offset="100%" stopColor="var(--color-lime)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((f) => (
          <line
            key={f}
            x1={PAD.left}
            x2={W - PAD.right}
            y1={PAD.top + innerH * f}
            y2={PAD.top + innerH * f}
            stroke="currentColor"
            strokeOpacity="0.12"
            strokeDasharray="3 5"
          />
        ))}
        <path d={area} fill="url(#area-fill)" />
        <path
          d={line}
          fill="none"
          stroke="var(--color-lime)"
          strokeWidth="2.5"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="draw-line"
          pathLength={1}
        />
        {xy.map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i === xy.length - 1 ? 4.5 : 2.5} fill="var(--color-lime)" />
        ))}
        {labels.map((label, i) => (
          <text
            key={label + i}
            x={i === 0 ? PAD.left : i === 1 ? W / 2 : W - PAD.right}
            y={H - 4}
            textAnchor={i === 0 ? "start" : i === 1 ? "middle" : "end"}
            fontSize="10"
            fill="currentColor"
            fillOpacity="0.6"
          >
            {label}
          </text>
        ))}
      </svg>
      {last && (
        <span
          aria-hidden
          className="absolute -translate-x-full -translate-y-full rounded-full bg-lime px-2.5 py-1 text-xs font-bold whitespace-nowrap text-night shadow-glow"
          style={{ left: `${(last[0] / W) * 100}%`, top: `${(last[1] / H) * 100}%` }}
        >
          {lastLabel}
        </span>
      )}
      <figcaption className="sr-only">{summary}</figcaption>
    </figure>
  );
}
