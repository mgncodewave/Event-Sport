import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * One key figure, as on the brand board: a tinted icon badge, the figure in the display face, the label under it and
 * an optional hint. The color is decoration only (the label says what the figure is). Long values use a smaller size.
 */
export function StatTile({
  label,
  value,
  icon: Icon,
  color,
  hint,
  compact = false,
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  /** Any CSS color (token or hex). */
  color: string;
  hint?: ReactNode;
  compact?: boolean;
}) {
  return (
    <li className="reveal night-card @container relative min-w-0 overflow-hidden rounded-card border border-line bg-surface p-4 shadow-soft-sm transition-transform motion-safe:hover:-translate-y-0.5 md:p-5">
      <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
        <span
          className="absolute -top-10 -right-10 size-28 rounded-full opacity-25 blur-2xl"
          style={{ background: color }}
        />
      </span>
      <div className={cn("flex gap-3 @min-[15rem]:gap-4", compact ? "flex-col items-start" : "items-center")}>
        <span
          aria-hidden
          className="pop-in grid size-11 shrink-0 place-items-center rounded-2xl @min-[15rem]:size-12"
          style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
        >
          <Icon className="size-5 @min-[15rem]:size-6" />
        </span>
        <div className="w-full min-w-0">
          <p
            className={cn(
              "num-display [overflow-wrap:anywhere] text-ink",
              compact
                ? "text-lg leading-tight @min-[10rem]:text-2xl @min-[16rem]:text-3xl"
                : "text-4xl @min-[15rem]:text-5xl",
            )}
          >
            {value}
          </p>
          <p className="mt-1 text-sm leading-snug font-semibold [overflow-wrap:anywhere] hyphens-auto text-muted">
            {label}
          </p>
        </div>
      </div>
      {hint && <p className="mt-3 text-sm text-muted">{hint}</p>}
    </li>
  );
}
