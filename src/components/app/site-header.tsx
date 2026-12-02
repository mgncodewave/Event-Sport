import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/fr";

const containers = { wide: "page-wide", page: "page", narrow: "page-narrow" } as const;

/**
 * Header of every page. `solid` (default) is the navy bar with the tricolor track line under it;
 * `clear` sits on top of a stadium surface (home page) and shows no bar of its own.
 */
export function SiteHeader({
  children,
  width = "page",
  tone = "solid",
  logoAlt = "",
}: {
  children?: React.ReactNode;
  /** Same container as the page below, so the brand lines up with the title and the content. */
  width?: keyof typeof containers;
  tone?: "solid" | "clear";
  /** Empty when the brand name beside the logo already says it; the home page names the logo. */
  logoAlt?: string;
}) {
  return (
    <header className={cn("relative text-white", tone === "solid" && "bg-navy")}>
      <div className={cn("flex min-h-16 items-center justify-between gap-4 md:min-h-20", containers[width])}>
        <Link href="/" className="flex min-h-11 items-center gap-3">
          <Image src="/logo-sporting241.png" alt={logoAlt} width={40} height={40} className="size-9 md:size-10" />
          <span className="font-display text-[1.65rem] leading-none font-extrabold tracking-wide uppercase md:text-3xl">
            {messages.app.name}
          </span>
        </Link>
        {children}
      </div>
      {tone === "solid" && (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-[3px]"
          style={{
            background:
              "linear-gradient(90deg, var(--color-green) 0 33.3%, var(--color-gold) 33.3% 66.6%, #5b8def 66.6%)",
          }}
        />
      )}
    </header>
  );
}
