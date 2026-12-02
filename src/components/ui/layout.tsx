import { Inbox, type LucideIcon } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/fr";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[14px] border border-line bg-white p-5 shadow-soft-sm", className)} {...props} />;
}

/** Green, gold, royal blue rule under section titles (charte). Decorative. */
export function TricolorRule({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("my-3 block h-1 w-24 rounded-sm", className)}
      style={{
        background:
          "linear-gradient(90deg, var(--color-green) 0 33%, var(--color-gold) 33% 66%, var(--color-royal) 66%)",
      }}
    />
  );
}

/** Loading placeholder. Hidden from assistive tech: announce loading with text elsewhere. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-[14px] bg-neutral-bg", className)} />;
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
    <div className="flex flex-col items-center gap-2 rounded-[14px] border border-dashed border-line bg-mist px-6 py-10 text-center">
      <Icon aria-hidden className="size-10 text-royal" />
      <p className="h-sub">{title}</p>
      {description && <p className="max-w-prose text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
