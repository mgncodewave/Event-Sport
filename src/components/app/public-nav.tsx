import Link from "next/link";
import { messages } from "@/messages/fr";

const t = messages.home.nav;

export type PublicSection = "home" | "events" | "none";

/**
 * Pill navigation of the public site (frosted glass on the dark header). Hidden below 1024 px (no room next to the
 * brand): on a phone the home call to action and the footer lead to the same places.
 */
export function PublicNav({ current }: { current: PublicSection }) {
  const items = [
    { href: "/", label: t.home, current: current === "home" },
    { href: "/evenements", label: t.events, current: current === "events" },
    { href: "/#comment", label: t.how, current: false },
    { href: "/staff/connexion", label: t.staff, current: false },
  ];
  return (
    <nav aria-label={t.label} className="glass hidden gap-1 rounded-full p-1.5 lg:flex">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.current ? "page" : undefined}
          className={
            item.current
              ? "flex min-h-11 items-center rounded-full bg-white px-3 text-sm font-bold whitespace-nowrap text-navy xl:px-5"
              : "flex min-h-11 items-center rounded-full px-3 text-sm font-medium whitespace-nowrap text-white/90 hover:bg-white/10 xl:px-5"
          }
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
