import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * One key figure: label and icon on top, the figure in the display face, a colored bar along the top edge.
 * The color is decoration only (the label says what the figure is). Long values (a price range) use a smaller size.
 */
export function StatTile({
  label,
  value,
  icon: Icon,
  color,
  compact = false,
}: {
  label: string;
  value: ReactNode;
  icon: LucideIcon;
  /** Any CSS color (token or hex). */
  color: string;
  compact?: boolean;
}) {
  return (
    <li className="reveal @container relative min-w-0 overflow-hidden rounded-card border border-line bg-white p-4 pt-5 shadow-soft-sm md:p-5 md:pt-6">
      <span aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: color }} />
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-sm leading-snug font-semibold text-muted">{label}</p>
        <span
          aria-hidden
          className="pop-in hidden size-9 shrink-0 place-items-center rounded-full text-navy @min-[12rem]:grid"
          style={{ background: `color-mix(in srgb, ${color} 16%, white)` }}
        >
          <Icon className="size-[1.1rem]" />
        </span>
      </div>
      <p
        className={cn(
          "num-display mt-3 text-navy",
          compact ? "text-[1.65rem] md:text-4xl @min-[11rem]:text-3xl" : "text-5xl md:text-6xl",
        )}
      >
        {value}
      </p>
    </li>
  );
}
