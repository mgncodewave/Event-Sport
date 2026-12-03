import Image from "next/image";
import Link from "next/link";
import { PublicNav, type PublicSection } from "@/components/app/public-nav";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/fr";

const containers = { wide: "page-wide", page: "page", narrow: "page-narrow" } as const;

/**
 * Header of the public site: brand, navigation, sign-in. `clear` sits on top of a stadium surface (home page),
 * `solid` is the navy bar with the tricolor line under it (every other public page).
 */
export function PublicHeader({
  current,
  tone = "solid",
  width = "wide",
  logoAlt = "",
}: {
  current: PublicSection;
  tone?: "solid" | "clear";
  width?: keyof typeof containers;
  /** Empty when the brand name beside the logo already says it; the home page names the logo. */
  logoAlt?: string;
}) {
  return (
    <header className={cn("relative text-white", tone === "solid" && "bg-navy")}>
      <div
        className={cn(
          "flex min-h-16 items-center justify-between gap-4 md:min-h-20",
          containers[width],
          tone === "clear" && "pt-2 md:pt-4",
        )}
      >
        <Link href="/" className="flex min-h-11 shrink-0 items-center gap-3">
          <Image src="/logo-sporting241.png" alt={logoAlt} width={44} height={44} className="size-10 md:size-11" />
          <span className="font-display text-[1.65rem] leading-none font-extrabold tracking-wide whitespace-nowrap uppercase md:text-3xl">
            {messages.app.name}
          </span>
        </Link>
        <PublicNav current={current} />
        <Button asChild size="sm" variant="light" className="whitespace-nowrap">
          <Link href="/connexion">{messages.home.login}</Link>
        </Button>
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
