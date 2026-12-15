import { BrandLogo } from "@/components/app/brand-logo";
import { Phone } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Stadium } from "@/components/ui/stadium";
import { officialContact } from "@/config/contact";
import { sec_auth } from "@/messages/sections/auth";
import { sec_home } from "@/messages/sections/home";
import { PageEnter } from "@/components/app/page-enter";

const messages = { auth: sec_auth, home: sec_home } as const;

const otherSpaces = {
  staff: { href: "/staff/connexion", ...messages.auth.staffLink },
  participant: { href: "/connexion", ...messages.auth.participantLink },
} as const;

/**
 * Sign-in layout. Laptop and up: a night panel (logo, headline, two plain facts) beside the form. Phone: a slim night
 * band with the logo, then the form at once: nothing to scroll past (DESIGN.md).
 */
export function AuthShell({
  title,
  lead,
  notice,
  otherSpace,
  children,
}: {
  title: string;
  lead: string;
  notice?: ReactNode;
  /** Which other sign-in space to offer in the top right corner. */
  otherSpace: keyof typeof otherSpaces;
  children: ReactNode;
}) {
  const other = otherSpaces[otherSpace];
  const cards = messages.home.cards;
  return (
    <PageEnter
      as="main"
      id="contenu"
      className="flex min-h-dvh flex-col bg-paper lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]"
    >
      <Stadium className="flex shrink-0 flex-col">
        <div className="relative z-10 flex flex-1 flex-col justify-between gap-8 px-5 py-4 sm:px-8 lg:px-12 lg:py-10">
          <Link href="/" className="flex min-h-11 items-center gap-3 self-start">
            <BrandLogo />
          </Link>
          <div className="hidden flex-col gap-8 lg:flex">
            <p className="font-display text-[clamp(2rem,1.2rem+2.4vw,3.25rem)] leading-[1] font-bold tracking-[-0.02em] text-balance">
              {messages.home.headline.join(" ")}
            </p>
            <dl className="grid max-w-md grid-cols-2 border-t border-white/15 pt-5">
              {[cards.payment, cards.ticket].map(({ title: factTitle, text }) => (
                <div key={factTitle} className="pr-5">
                  <dt className="font-semibold text-lime">{factTitle}</dt>
                  <dd className="mt-1 text-sm text-white/85">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </Stadium>

      <div className="flex flex-1 flex-col bg-paper px-5 pt-6 pb-5 sm:px-8 lg:px-10 lg:py-6">
        {/* The other space (participant or staff) is rarely the next page: no prefetch, its code stays off this page (E6). */}
        <p className="flex flex-wrap items-center justify-end gap-x-2 text-sm text-muted max-lg:hidden">
          {other.question}
          <Link
            href={other.href}
            prefetch={false}
            className="inline-flex min-h-11 items-center font-semibold text-forest underline underline-offset-4"
          >
            {other.link}
          </Link>
        </p>
        <div className="m-auto flex w-full max-w-form flex-col gap-5 py-6 lg:py-6 lg:[@media(min-height:800px)]:py-10">
          {notice}
          <div>
            <h1 className="h-section text-[clamp(1.75rem,1.2rem+1.8vw,2.6rem)]">{title}</h1>
            <p className="mt-4 text-muted">{lead}</p>
          </div>
          {children}
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted lg:hidden">
            {other.question}
            <Link
              href={other.href}
              prefetch={false}
              className="inline-flex min-h-11 items-center font-semibold text-forest underline underline-offset-4"
            >
              {other.link}
            </Link>
          </p>
        </div>
        <div className="flex flex-col items-center justify-between gap-x-6 gap-y-1 border-t border-line pt-3 text-sm text-muted sm:flex-row">
          <p>{messages.auth.copyright}</p>
          <p className="flex flex-wrap items-center justify-center gap-x-2">
            {messages.auth.help}
            <a
              href={`tel:${officialContact.phoneE164}`}
              className="inline-flex min-h-11 items-center gap-1.5 font-medium text-ink underline"
            >
              <Phone aria-hidden className="size-4" />
              {officialContact.phoneDisplay}
            </a>
          </p>
        </div>
      </div>
    </PageEnter>
  );
}
