import { BrandLogo, BrandStripe } from "@/components/app/brand-logo";
import Link from "next/link";
import { cn } from "@/lib/cn";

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
    <header className={cn("relative text-white", tone === "solid" && "bg-ink")}>
      <div className={cn("flex min-h-16 items-center justify-between gap-4 md:min-h-20", containers[width])}>
        <Link href="/" className="flex min-h-11 items-center gap-3">
          <BrandLogo alt={logoAlt} size="md" />
        </Link>
        {children}
      </div>
      {tone === "solid" && <BrandStripe />}
    </header>
  );
}
