import { ArrowLeft, ExternalLink, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { StaffNav } from "@/components/app/staff-nav";
import { TricolorRule } from "@/components/ui/layout";
import { SportScene } from "@/components/ui/sport-scene";
import { Stadium } from "@/components/ui/stadium";
import { officialContact } from "@/config/contact";
import { messages } from "@/messages/fr";
import { PageEnter } from "@/components/app/page-enter";

function Brand() {
  return (
    <Link href="/staff" className="flex min-h-11 items-center gap-3 text-white">
      <Image src="/logo-sporting241.png" alt="" width={40} height={40} className="size-9" />
      <span className="font-display text-[1.65rem] leading-none font-extrabold tracking-wide uppercase">
        {messages.app.name}
      </span>
    </Link>
  );
}

/**
 * Frame of the back-office: a royal-blue border (same as the home and sign-in pages) around the stadium surface.
 * On top of it, a frosted menu (left column on laptops, a bar under the brand on phones and tablets) and one big
 * rounded sheet of pale paper that holds the page.
 * Spacing comes from the tokens in globals.css, so every page breathes the same way on every screen size.
 */
export function StaffShell({
  title,
  lead,
  back,
  badges,
  actions,
  children,
}: {
  title: string;
  lead?: string;
  back?: { href: string; label: string };
  badges?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-royal p-2 sm:p-3">
      <Stadium className="flex min-h-[calc(100dvh-1rem)] flex-col rounded-[1.75rem] p-2 sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-[2.25rem] sm:p-3 lg:p-4">
        <div className="mx-auto flex w-full max-w-[104rem] flex-1 flex-col gap-2 sm:gap-3 lg:flex-row lg:gap-4">
          <aside className="glass shrink-0 p-3 sm:p-4 lg:w-64 lg:p-5 xl:w-72">
            <div className="flex flex-col gap-3 lg:sticky lg:top-5 lg:h-[calc(100dvh-4.5rem)] lg:gap-6">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <Brand />
                <Link
                  href="/"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-3 text-sm text-white/85 hover:bg-white/10 hover:text-white lg:hidden"
                >
                  <span className="max-[380px]:sr-only">{messages.staff.nav.site}</span>
                  <ExternalLink aria-hidden className="size-3.5" />
                </Link>
              </div>
              <div className="lg:hidden">
                <StaffNav variant="top" />
              </div>
              <div className="hidden lg:block">
                <StaffNav variant="side" />
              </div>
              <div className="mt-auto hidden flex-col gap-3 lg:flex">
                <div className="glass flex flex-col gap-1 p-4">
                  <p className="text-sm font-semibold">{messages.staff.nav.help}</p>
                  <a
                    href={`tel:${officialContact.phoneE164}`}
                    className="inline-flex min-h-11 items-center gap-2 text-sm text-white/90 underline underline-offset-4 hover:text-white"
                  >
                    <Phone aria-hidden className="size-4" />
                    {officialContact.phoneDisplay}
                  </a>
                </div>
                <TricolorRule onDark className="my-0" />
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center gap-2 text-sm text-white/85 underline underline-offset-4 hover:text-white"
                >
                  {messages.staff.nav.site}
                  <ExternalLink aria-hidden className="size-3.5" />
                </Link>
              </div>
            </div>
          </aside>

          <PageEnter
            as="main"
            id="contenu"
            className="paper relative isolate flex min-w-0 flex-1 flex-col gap-(--space-stack) rounded-[1.5rem] p-4 text-navy shadow-lift sm:p-6 lg:rounded-[1.75rem] lg:p-8 xl:p-10"
          >
            <SportScene tone="light" />
            <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between md:gap-8">
              <div className="min-w-0">
                {back && (
                  <Link
                    href={back.href}
                    className="mb-1 inline-flex min-h-11 items-center gap-1.5 self-start font-medium text-royal underline underline-offset-4 hover:text-blue-deep"
                  >
                    <ArrowLeft aria-hidden className="size-4" />
                    {back.label}
                  </Link>
                )}
                <h1 className="h-section break-words">{title}</h1>
                <TricolorRule />
                {lead && <p className="max-w-prose text-muted md:text-lg">{lead}</p>}
                {badges && <div className="mt-3 flex flex-wrap gap-2">{badges}</div>}
              </div>
              {actions && <div className="flex shrink-0 flex-wrap gap-3">{actions}</div>}
            </header>
            {children}
          </PageEnter>
        </div>
      </Stadium>
    </div>
  );
}
