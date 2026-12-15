import Link from "next/link";
import { cn } from "@/lib/cn";
import { sec_help } from "@/messages/sections/help";
import { sec_home } from "@/messages/sections/home";

const messages = { home: sec_home } as const;

const t = messages.home.nav;

export type PublicSection = "home" | "events" | "help" | "none";

export interface NavItem {
  href: string;
  label: string;
  current: boolean;
}

/** Four entries only (Hick's law): what a visitor came for. The organiser area lives in the footer. */
export function publicNavItems(current: PublicSection): NavItem[] {
  return [
    { href: "/", label: t.home, current: current === "home" },
    { href: "/evenements", label: t.events, current: current === "events" },
    { href: "/aide", label: sec_help.navLabel, current: current === "help" },
    { href: "/#contact", label: t.contact, current: false },
  ];
}

/**
 * Pill navigation of the public site (a plate on the dark header), from 1024 px. The page you are on is a
 * filled pill with `aria-current`, so its place is shown by shape and weight, not by colour alone.
 */
export function PublicNav({ current }: { current: PublicSection }) {
  return (
    <nav aria-label={t.label} className="glass hidden gap-1 rounded-full p-1.5 lg:flex">
      {publicNavItems(current).map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.current ? "page" : undefined}
          className={cn(
            "press flex min-h-11 items-center rounded-full px-4 text-sm whitespace-nowrap transition-colors duration-200 xl:px-5",
            item.current ? "bg-lime font-bold text-night" : "font-medium text-white/90 hover:bg-white/10",
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
