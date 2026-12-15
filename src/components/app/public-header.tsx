import { BrandLogo, BrandStripe } from "@/components/app/brand-logo";
import Link from "next/link";
import { MobileMenu } from "@/components/app/mobile-menu";
import { PublicNav, publicNavItems, type PublicSection } from "@/components/app/public-nav";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { sec_home } from "@/messages/sections/home";

const messages = { home: sec_home } as const;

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
    <header className={cn("relative text-white", tone === "solid" && "bg-ink")}>
      <div
        className={cn(
          "flex min-h-16 items-center justify-between gap-4 md:min-h-20",
          containers[width],
          tone === "clear" && "pt-2 md:pt-4",
        )}
      >
        <Link href="/" className="flex min-h-11 shrink-0 items-center gap-3">
          <BrandLogo alt={logoAlt} size="md" />
        </Link>
        <PublicNav current={current} />
        <div className="flex items-center gap-2">
          {/* Below 480 px the sign-in link moves into the menu: the brand needs the room. */}
          <div className="hidden sm:block">
            <Button asChild size="sm" variant="light" className="whitespace-nowrap">
              <Link href="/connexion">{messages.home.login}</Link>
            </Button>
          </div>
          <MobileMenu items={publicNavItems(current)} login={{ href: "/connexion", label: messages.home.login }} />
        </div>
      </div>
      {tone === "solid" && <BrandStripe />}
    </header>
  );
}
