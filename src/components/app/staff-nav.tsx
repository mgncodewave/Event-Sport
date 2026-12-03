"use client";

import { CalendarDays, FileCheck2, LayoutDashboard, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/fr";

const t = messages.staff.nav;

/** The review queue and files live under an event's address but belong to "Documents", not to "Événements". */
const REVIEW_PATH = /^\/staff\/(documents|evenements\/[^/]+\/documents)(\/|$)/;

const links: { href: string; label: string; icon: LucideIcon; exact?: boolean; match?: (path: string) => boolean }[] = [
  { href: "/staff", label: t.home, icon: LayoutDashboard, exact: true },
  {
    href: "/staff/evenements",
    label: t.events,
    icon: CalendarDays,
    match: (path) => path.startsWith("/staff/evenements") && !REVIEW_PATH.test(path),
  },
  { href: "/staff/documents", label: t.documents, icon: FileCheck2, match: (path) => REVIEW_PATH.test(path) },
];
/** Announced steps of the roadmap: shown so the team sees what comes, but not links yet. */
const upcoming: { label: string; icon: LucideIcon }[] = [{ label: t.finance, icon: Wallet }];

/**
 * Navigation of the back-office. `side` is the left column on laptops, `top` the row of pills under the brand on
 * phones and tablets. The current page is marked with aria-current and a filled pill (not by color alone).
 */
export function StaffNav({ variant }: { variant: "side" | "top" }) {
  const pathname = usePathname();
  const side = variant === "side";
  return (
    <nav aria-label={t.label}>
      <ul className={cn("flex gap-1.5", side ? "flex-col" : "flex-wrap")}>
        {links.map(({ href, label, icon: Icon, exact, match }) => {
          const current = match
            ? match(pathname)
            : exact
              ? pathname === href
              : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href} className={cn(!side && "flex-auto sm:flex-none")}>
              <Link
                href={href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2.5 rounded-full px-3 text-sm font-semibold whitespace-nowrap transition-colors sm:justify-start sm:gap-3 sm:px-4",
                  current ? "bg-white text-navy shadow-soft-sm" : "text-white/90 hover:bg-white/10",
                )}
              >
                <Icon
                  aria-hidden
                  className={cn("size-[1.15rem]", current && "text-royal", !side && "max-[380px]:hidden")}
                />
                {label}
              </Link>
            </li>
          );
        })}
        {side &&
          upcoming.map(({ label, icon: Icon }) => (
            <li
              key={label}
              className="flex min-h-11 items-center gap-3 rounded-full px-4 text-sm font-medium text-white/70"
            >
              <Icon aria-hidden className="size-[1.15rem]" />
              {label}
              <span className="ml-auto rounded-full bg-white/12 px-2 py-0.5 text-xs font-semibold text-white/85">
                {t.soon}
              </span>
            </li>
          ))}
      </ul>
    </nav>
  );
}
