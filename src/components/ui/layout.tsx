import { Inbox, type LucideIcon } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { sec_ui } from "@/messages/sections/ui";

const messages = { ui: sec_ui } as const;

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-card border border-line bg-surface p-5 shadow-soft-sm md:p-6", className)} {...props} />
  );
}

/** Loading placeholder. Hidden from assistive tech: announce loading with text elsewhere. */
export function Skeleton({ className, onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <div
      aria-hidden
      className={cn("animate-pulse rounded-card", onDark ? "bg-white/10" : "bg-neutral-bg", className)}
    />
  );
}

export function EmptyState({
  title = messages.ui.emptyTitle,
  description,
  icon: Icon = Inbox,
  action,
}: {
  title?: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line bg-surface/70 px-6 py-12 text-center">
      <span aria-hidden className="hop mb-1 grid size-16 place-items-center rounded-full bg-forest-bg">
        <Icon className="size-8 text-forest" />
      </span>
      <p className="h-sub">{title}</p>
      {description && <p className="max-w-prose text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
