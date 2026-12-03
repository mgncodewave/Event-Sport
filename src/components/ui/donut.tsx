import { cn } from "@/lib/cn";

export interface DonutSlice {
  label: string;
  value: number;
  /** Any CSS color (token or hex). The legend repeats label and value, so color is never the only cue. */
  color: string;
}

const SIZE = 120;
const STROKE = 16;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Ring chart in plain SVG (no chart library, so nothing to download). The centre shows the total; the legend beside
 * it lists every slice with its number. Hidden from assistive tech: the legend carries the same information as text.
 */
export function Donut({
  slices,
  total,
  totalLabel,
  className,
}: {
  slices: DonutSlice[];
  total: number;
  totalLabel: string;
  className?: string;
}) {
  const sum = slices.reduce((acc, slice) => acc + slice.value, 0);
  let offset = 0;
  return (
    // Side by side only when the CARD is wide enough (container query, not screen width): a narrow card stacks them.
    <div
      className={cn(
        "flex flex-col items-center gap-5 @[26rem]:flex-row @[26rem]:justify-center @[26rem]:gap-8",
        className,
      )}
    >
      <div className="relative size-36 shrink-0 @[26rem]:size-40" aria-hidden>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-full -rotate-90">
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke="var(--color-neutral-bg)"
            strokeWidth={STROKE}
          />
          {sum > 0 &&
            slices
              .filter((slice) => slice.value > 0)
              .map((slice) => {
                const length = (slice.value / sum) * CIRCUMFERENCE;
                const gap = slices.filter((s) => s.value > 0).length > 1 ? 3 : 0;
                const circle = (
                  <circle
                    key={slice.label}
                    cx={SIZE / 2}
                    cy={SIZE / 2}
                    r={RADIUS}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={STROKE}
                    strokeDasharray={`${Math.max(length - gap, 0)} ${CIRCUMFERENCE}`}
                    strokeDashoffset={-offset}
                  />
                );
                offset += length;
                return circle;
              })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="num-display text-5xl text-navy">{total}</span>
          <span className="text-xs font-medium text-muted">{totalLabel}</span>
        </div>
      </div>
      <ul className="grid w-full max-w-72 min-w-0 gap-2 @[26rem]:w-auto @[26rem]:flex-1">
        {slices.map((slice) => (
          <li key={slice.label} className="flex min-w-0 items-center gap-3">
            <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ background: slice.color }} />
            <span className="text-sm text-navy">{slice.label}</span>
            <span className="num-display ml-auto text-2xl text-navy">{slice.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
