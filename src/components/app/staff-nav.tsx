"use client";

import {
  Banknote,
  CalendarDays,
  CircleHelp,
  FileCheck2,
  LayoutDashboard,
  ShieldCheck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { sec_help } from "@/messages/sections/help";
import { sec_orgTeam } from "@/messages/sections/orgTeam";
import { sec_staff } from "@/messages/sections/staff";

const messages = { staff: sec_staff } as const;

const t = messages.staff.nav;

/** The review queue and files live under an event's address but belong to "Documents", not to "Événements". */
const REVIEW_PATH = /^\/staff\/(documents|evenements\/[^/]+\/documents)(\/|$)/;
/** The cash desk and the money pages also live under an event's address but belong to their own entries. */
const DESK_PATH = /^\/staff\/(guichet|evenements\/[^/]+\/guichet)(\/|$)/;
const MONEY_PATH = /^\/staff\/(paiements|evenements\/[^/]+\/paiements)(\/|$)/;

type NavLink = { href: string; label: string; icon: LucideIcon; exact?: boolean; match?: (path: string) => boolean };

const links: NavLink[] = [
  { href: "/staff", label: t.home, icon: LayoutDashboard, exact: true },
  {
    href: "/staff/evenements",
    label: t.events,
    icon: CalendarDays,
    match: (path) =>
      path.startsWith("/staff/evenements") &&
      !REVIEW_PATH.test(path) &&
      !DESK_PATH.test(path) &&
      !MONEY_PATH.test(path),
  },
  { href: "/staff/documents", label: t.documents, icon: FileCheck2, match: (path) => REVIEW_PATH.test(path) },
  { href: "/staff/guichet", label: t.desk, icon: Banknote, match: (path) => DESK_PATH.test(path) },
  { href: "/staff/paiements", label: t.finance, icon: Wallet, match: (path) => MONEY_PATH.test(path) },
];
const teamLink: NavLink = { href: "/staff/equipe", label: sec_orgTeam.navLabel, icon: Users };
const helpLink: NavLink = { href: "/staff/aide", label: sec_help.navLabel, icon: CircleHelp };
const adminLink: NavLink = { href: "/staff/administration", label: t.admin, icon: ShieldCheck };

/**
 * Navigation of the back-office. `side` is the left column on laptops, `top` the row of pills under the brand on
 * phones and tablets. The current page is marked with aria-current and a filled pill (not by color alone).
 */
export function StaffNav({
  variant,
  admin = false,
  manager = false,
}: {
  variant: "side" | "top";
  admin?: boolean;
  manager?: boolean;
}) {
  const pathname = usePathname();
  const side = variant === "side";
  return (
    <nav aria-label={t.label}>
      <ul className={cn("flex gap-1.5", side ? "flex-col" : "flex-wrap")}>
        {[...links, ...(manager ? [teamLink] : []), ...(admin ? [adminLink] : []), helpLink].map(
          ({ href, label, icon: Icon, exact, match }) => {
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
                    "flex min-h-11 items-center justify-center gap-2.5 px-3 text-sm font-semibold whitespace-nowrap transition-colors sm:justify-start sm:gap-3 sm:px-4",
                    side ? "min-h-12 rounded-xl" : "rounded-full",
                    current ? "bg-lime text-night" : "text-white/90 hover:bg-white/8 hover:text-white",
                  )}
                >
                  <Icon aria-hidden className={cn("size-[1.15rem]", !side && "max-[380px]:hidden")} />
                  {label}
                </Link>
              </li>
            );
          },
        )}
      </ul>
    </nav>
  );
}
