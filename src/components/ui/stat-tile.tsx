import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * One key figure, scoreboard style (DESIGN.md §3): the figure in the display face, the label under it, an optional
 * hint. Cells sit side by side in a list separated by hairlines; no icon badge, no tint (DESIGN.md §5). `icon` and
 * `color` are still accepted so existing callers compile; they are not drawn.
 */
export function StatTile({
  label,
  value,
  hint,
  compact = false,
}: {
  label: string;
  value: ReactNode;
  icon?: LucideIcon;
  color?: string;
  hint?: ReactNode;
  compact?: boolean;
}) {
  return (
    <li className="@container flex min-w-0 flex-col gap-1 rounded-card border border-line bg-surface p-4 md:p-5">
      <p
        className={cn(
          "num-display [overflow-wrap:anywhere] text-ink",
          compact ? "text-2xl leading-tight @min-[12rem]:text-3xl" : "text-4xl @min-[15rem]:text-5xl",
        )}
      >
        {value}
      </p>
      <p className="text-sm leading-snug font-semibold [overflow-wrap:anywhere] hyphens-auto text-muted">{label}</p>
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
    </li>
  );
}
