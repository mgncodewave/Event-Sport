import { Inbox, QrCode, type LucideIcon } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/fr";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-card border border-line bg-surface p-5 shadow-soft-sm md:p-6", className)} {...props} />
  );
}

/** Green, gold, royal blue rule under titles (charte): three slanted strips like track markings. Decorative. */
export function TricolorRule({ className, onDark = false }: { className?: string; onDark?: boolean }) {
  return (
    <span aria-hidden className={cn("my-4 flex h-1.5 w-28 -skew-x-[24deg] gap-1", className)}>
      <span className="flex-1 bg-green" />
      <span className="flex-1 bg-coral" />
      <span className={cn("flex-1", onDark ? "bg-lime" : "bg-forest")} />
    </span>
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

const bibSizes = {
  sm: {
    box: "w-28 p-2.5 rounded-lg",
    number: "text-[3.1rem]",
    brand: "text-[0.55rem]",
    qr: "size-5",
    rule: "w-10 h-1",
    hole: "size-1.5",
  },
  md: {
    box: "w-64 p-5 rounded-xl lg:w-72",
    number: "text-[5.9rem] lg:text-[6.6rem]",
    brand: "text-base",
    qr: "size-9",
    rule: "w-20 h-1.5",
    hole: "size-2.5",
  },
  lg: {
    box: "w-72 p-6 rounded-2xl sm:w-80",
    number: "text-[6.6rem] sm:text-[7.4rem]",
    brand: "text-lg sm:text-xl",
    qr: "size-11",
    rule: "w-24 h-2",
    hole: "size-3",
  },
} as const;

/**
 * A race bib: the signature object of the brand (241 is Gabon's calling code). Purely decorative, so it is
 * hidden from assistive technology. It drops in once on load and then stays still.
 */
export function Bib({
  number = "241",
  size = "md",
  className,
}: {
  number?: string;
  size?: keyof typeof bibSizes;
  className?: string;
}) {
  const sizing = bibSizes[size];
  return (
    <div
      aria-hidden
      className={cn(
        "relative flex aspect-[4/5] -rotate-3 flex-col justify-between overflow-hidden bg-surface text-ink shadow-lift motion-safe:animate-[bib-in_1s_cubic-bezier(0.2,0.8,0.2,1)_0.35s_both]",
        sizing.box,
        className,
      )}
    >
      {["top-2 left-2", "top-2 right-2", "bottom-2 left-2", "bottom-2 right-2"].map((position) => (
        <span
          key={position}
          className={cn("absolute rounded-full bg-ink/15 ring-2 ring-ink/10", sizing.hole, position)}
        />
      ))}
      <span className={cn("mt-2 flex -skew-x-[24deg] gap-1", sizing.rule)}>
        <span className="flex-1 bg-green" />
        <span className="flex-1 bg-coral" />
        <span className="flex-1 bg-forest" />
      </span>
      <span className={cn("num-display text-forest", sizing.number)}>{number}</span>
      <span className="flex items-end justify-between">
        <span className={cn("font-display leading-none font-extrabold uppercase", sizing.brand)}>Events Sporting</span>
        <QrCode className={sizing.qr} strokeWidth={1.6} />
      </span>
    </div>
  );
}
