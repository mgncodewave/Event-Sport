import Image from "next/image";
import { cn } from "@/lib/cn";
import { sec_app } from "@/messages/sections/app";

const messages = { app: sec_app } as const;

/**
 * Events Sporting logo (planche de marque, D-094): the round badge and the two-line wordmark, slanted like the
 * brand board. The wordmark is real text (sharp at any size, read by screen readers once); the badge is decorative
 * unless `alt` names it. `tone="dark"` sits on vert nuit (white + lime), `tone="light"` on paper (ink + forest green,
 * since lime text is unreadable on white).
 */
export function BrandLogo({
  tone = "dark",
  size = "md",
  alt = "",
  showWordmark = true,
  className,
}: {
  tone?: "dark" | "light";
  size?: "sm" | "md" | "lg";
  alt?: string;
  showWordmark?: boolean;
  className?: string;
}) {
  const badge = { sm: "size-9", md: "size-9 md:size-11", lg: "size-14 md:size-16" }[size];
  const words = { sm: "text-[0.95rem]", md: "text-[0.9rem] md:text-[1.15rem]", lg: "text-[1.35rem] md:text-[1.6rem]" }[
    size
  ];
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2 pr-1.5", className)}>
      <Image
        src="/brand/badge-96.webp"
        alt={alt}
        width={96}
        height={96}
        className={cn(badge, "shrink-0 rounded-full")}
      />
      {showWordmark && (
        <span
          className={cn(
            "flex -skew-x-8 flex-col pr-0.5 font-display leading-[0.92] font-bold tracking-[-0.01em] whitespace-nowrap uppercase",
            words,
          )}
        >
          <span className={tone === "dark" ? "text-white" : "text-ink"}>{messages.app.brandTop}</span>
          <span className={tone === "dark" ? "text-lime" : "text-forest"}>{messages.app.brandBottom}</span>
        </span>
      )}
    </span>
  );
}

/** Hairline under a solid header, where the night band of the page starts (DESIGN.md: no decorative stripes). */
export function BrandStripe({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-px bg-white/10", className)} />
  );
}
