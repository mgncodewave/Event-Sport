import { Inbox, QrCode, type LucideIcon } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/fr";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-card border border-line bg-white p-5 shadow-soft-sm md:p-6", className)} {...props} />
  );
}

/** Green, gold, royal blue rule under titles (charte): three slanted strips like track markings. Decorative. */
export function TricolorRule({ className, onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <span aria-hidden className={cn("my-4 flex h-1.5 w-28 -skew-x-[24deg] gap-1", className)}>
      <span className="flex-1 bg-green" />
      <span className="flex-1 bg-gold" />
      <span className={cn("flex-1", onDark ? "bg-[#5b8def]" : "bg-royal")} />
    </span>
  );
}

/** Loading placeholder. Hidden from assistive tech: announce loading with text elsewhere. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-card bg-neutral-bg", className)} />;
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
    <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line bg-white/70 px-6 py-12 text-center">
      <span aria-hidden className="mb-1 grid size-16 place-items-center rounded-full bg-royal-bg">
        <Icon className="size-8 text-royal" />
      </span>
      <p className="h-sub">{title}</p>
      {description && <p className="max-w-prose text-muted">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/**
 * A race bib: the signature object of the brand (241 is Gabon's calling code). Purely decorative, so it is
 * hidden from assistive technology. It drops in once on load and then stays still.
 */
export function Bib({ number = "241", className }: { number?: string; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative flex aspect-[4/5] w-64 -rotate-3 flex-col justify-between overflow-hidden rounded-xl bg-white p-5 text-navy shadow-lift motion-safe:animate-[bib-in_1s_cubic-bezier(0.2,0.8,0.2,1)_0.35s_both] lg:w-72",
        className,
      )}
    >
      {["top-3 left-3", "top-3 right-3", "bottom-3 left-3", "bottom-3 right-3"].map((position) => (
        <span
          key={position}
          className={cn("absolute size-2.5 rounded-full bg-navy/15 ring-2 ring-navy/10", position)}
        />
      ))}
      <span className="mt-3 flex h-1.5 w-20 -skew-x-[24deg] gap-1">
        <span className="flex-1 bg-green" />
        <span className="flex-1 bg-gold" />
        <span className="flex-1 bg-royal" />
      </span>
      <span className="num-display -ml-1 text-[8.5rem] text-royal lg:text-[9.5rem]">{number}</span>
      <span className="flex items-end justify-between">
        <span className="font-display text-2xl leading-none font-extrabold uppercase">Event Sport</span>
        <QrCode className="size-9" strokeWidth={1.6} />
      </span>
    </div>
  );
}
