"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { NavItem } from "@/components/app/public-nav";
import { cn } from "@/lib/cn";
import { messages } from "@/messages/fr";

const t = messages.home.nav;

/**
 * Phone and tablet menu (below 1024 px). The panel grows out of the button's corner instead of replacing the page,
 * the page behind is blurred, and the icon turns from "menu" to "close" with a soft blur cross-fade.
 */
export function MobileMenu({ items, login }: { items: NavItem[]; login: { href: string; label: string } }) {
  const [open, setOpen] = useState(false);
  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger
        className="press grid size-11 place-items-center rounded-full border-2 border-white/70 text-white lg:hidden"
        aria-label={t.open}
      >
        <Menu aria-hidden className="icon-in size-5" />
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="overlay-blur fixed inset-0 z-40" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="sheet-grow fixed top-3 right-3 z-50 w-[min(22rem,calc(100vw-1.5rem))] origin-top-right rounded-card border border-white/15 bg-night p-3 pt-16 text-white shadow-lift"
        >
          <DialogPrimitive.Title className="sr-only">{t.label}</DialogPrimitive.Title>
          <nav aria-label={t.label}>
            <ul className="flex flex-col gap-1">
              {items.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={item.current ? "page" : undefined}
                    className={cn(
                      "press flex min-h-12 items-center rounded-2xl px-4 text-base",
                      item.current ? "bg-lime font-bold text-night" : "font-medium hover:bg-white/10",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Link
            href={login.href}
            onClick={() => setOpen(false)}
            className="press mt-3 flex min-h-12 items-center justify-center rounded-full border-2 border-white/70 font-bold sm:hidden"
          >
            {login.label}
          </Link>
          <DialogPrimitive.Close
            className="press absolute top-3 right-3 grid size-11 place-items-center rounded-full border-2 border-white/70"
            aria-label={t.close}
          >
            <X aria-hidden className="icon-in size-5" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
