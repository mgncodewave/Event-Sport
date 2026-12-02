import Link from "next/link";
import { messages } from "@/messages/fr";

const t = messages.home.nav;

/** Pill navigation of the home page (frosted glass on the stadium). Hidden below 1024 px (no room next to the brand). */
export function HomeNav() {
  const items = [
    { href: "/", label: t.home, current: true },
    { href: "#comment", label: t.how, current: false },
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
              ? "flex min-h-11 items-center rounded-full bg-white px-5 text-sm font-bold text-navy"
              : "flex min-h-11 items-center rounded-full px-5 text-sm font-medium text-white/90 hover:bg-white/10"
          }
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
