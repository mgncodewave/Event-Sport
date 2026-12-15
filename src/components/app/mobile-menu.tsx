"use client";

import { Menu } from "lucide-react";
import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import type { NavItem } from "@/components/app/public-nav";
import { sec_home } from "@/messages/sections/home";

const messages = { home: sec_home } as const;

const t = messages.home.nav;

// The dialog (Radix focus trap, scroll lock, portal) is only needed after the first tap: keep it out of the page's first load.
const MobileMenuPanel = dynamic(() => import("@/components/app/mobile-menu-panel").then((m) => m.MobileMenuPanel));

/**
 * Phone and tablet menu (below 1024 px). The panel grows out of the button's corner instead of replacing the page,
 * the page behind is blurred, and the icon turns from "menu" to "close" with a soft blur cross-fade.
 */
export function MobileMenu({ items, login }: { items: NavItem[]; login: { href: string; label: string } }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen(true)}
        onPointerEnter={() => void import("@/components/app/mobile-menu-panel")}
        onFocus={() => void import("@/components/app/mobile-menu-panel")}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="press grid size-11 place-items-center rounded-full border-2 border-white/70 text-white lg:hidden"
        aria-label={t.open}
      >
        <Menu aria-hidden className="icon-in size-5" />
      </button>
      {open ? (
        <MobileMenuPanel
          items={items}
          login={login}
          onClose={() => setOpen(false)}
          returnFocus={() => trigger.current?.focus()}
        />
      ) : null}
    </>
  );
}
