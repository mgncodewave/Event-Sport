"use client";

import { Phone } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { officialContact } from "@/config/contact";
import { sec_home } from "@/messages/sections/home";

const messages = { home: sec_home } as const;

const t = messages.home.mobileBar;

/**
 * Phone action bar (below 768 px), always in reach of the thumb: the main action is the widest button (Fitts), the
 * call button sits beside it. Two choices only (Hick). Never the same link as the page you are on: on the events
 * list the main action becomes "ask a question".
 */
export function MobileActionBar() {
  const onEvents = usePathname() === "/evenements";
  return (
    <nav
      aria-label={t.label}
      className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-white/15 bg-night/90 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
    >
      <Button asChild variant="light" className="shrink-0 px-4">
        <a href={`tel:${officialContact.phoneE164}`}>
          <Phone aria-hidden className="size-5" />
          {t.call}
        </a>
      </Button>
      <Button asChild size="lg" className="flex-1">
        {onEvents ? <Link href="/#contact">{t.ask}</Link> : <Link href="/evenements">{messages.home.cta}</Link>}
      </Button>
    </nav>
  );
}
