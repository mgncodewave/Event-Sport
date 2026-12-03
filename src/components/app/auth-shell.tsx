import { Phone, QrCode, Wallet } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Bib, TricolorRule } from "@/components/ui/layout";
import { Stadium } from "@/components/ui/stadium";
import { TrackScene } from "@/components/ui/track-scene";
import { officialContact } from "@/config/contact";
import { messages } from "@/messages/fr";
import { PageEnter } from "@/components/app/page-enter";

const otherSpaces = {
  staff: { href: "/staff/connexion", ...messages.auth.staffLink },
  participant: { href: "/connexion", ...messages.auth.participantLink },
} as const;

/**
 * Sign-in layout in a colored frame. Laptop and up: the left panel is the "picture" (athletics track, bib, two
 * proof chips, headline) and the form sits on a clean white side. Phone: a compact picture on top and the form
 * on a white sheet that slides over it, so the form is reachable without scrolling past decoration.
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
    <PageEnter as="main" id="contenu" className="min-h-dvh bg-royal p-2 sm:p-3">
      <div className="flex min-h-[calc(100dvh-1rem)] flex-col overflow-hidden rounded-[1.75rem] bg-night sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-[2.25rem] lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-3 lg:bg-white lg:p-3">
        <Stadium
          sports="over-track"
          className="flex min-h-[17rem] shrink-0 flex-col sm:min-h-[21rem] lg:min-h-0 lg:rounded-[1.75rem]"
        >
          <TrackScene />
          <div
            aria-hidden
            className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-night via-night/75 to-transparent"
          />
          <div className="relative z-10 flex flex-1 flex-col justify-between gap-6 px-5 pt-5 pb-14 sm:px-8 sm:pt-7 lg:px-12 lg:py-8">
            <Link href="/" className="flex min-h-11 items-center gap-3 self-start">
              <Image src="/logo-sporting241.png" alt="" width={40} height={40} className="size-9 md:size-10" />
              <span className="font-display text-[1.65rem] leading-none font-extrabold tracking-wide uppercase md:text-3xl">
                {messages.app.name}
              </span>
            </Link>
            <div className="flex flex-col gap-6 lg:gap-8">
              {/* Height tiers: on a laptop screen the picture must never push the form out of the frame. */}
              <div aria-hidden className="hidden justify-end pr-3 lg:[@media(min-height:740px)]:flex">
                <Bib size="md" />
              </div>
              <ul aria-hidden className="hidden flex-col gap-3 lg:[@media(min-height:920px)]:flex">
                {[
                  { icon: Wallet, ...cards.payment },
                  { icon: QrCode, ...cards.ticket },
                ].map(({ icon: Icon, title: chipTitle, text }) => (
                  <li key={chipTitle} className="glass flex items-center gap-4 self-start py-3 pr-6 pl-3">
                    <span className="grid size-11 place-items-center rounded-full bg-cta text-navy">
                      <Icon className="size-5" />
                    </span>
                    <span className="flex flex-col leading-snug">
                      <span className="font-semibold">{chipTitle}</span>
                      <span className="text-sm text-white/85">{text}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="font-display text-[clamp(2.25rem,1.4rem+3vw,3.5rem)] leading-[0.95] font-extrabold uppercase">
                {messages.home.headline.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))}
              </p>
            </div>
          </div>
        </Stadium>

        <div className="relative z-10 flex flex-1 flex-col rounded-t-[2rem] bg-white px-5 pt-7 pb-5 max-lg:-mt-9 sm:px-8 lg:rounded-none lg:px-10 lg:py-6">
          <p className="flex flex-wrap items-center justify-end gap-x-2 text-sm text-muted max-lg:hidden">
            {other.question}
            <Link
              href={other.href}
              className="inline-flex min-h-11 items-center font-semibold text-royal underline underline-offset-4"
            >
              {other.link}
            </Link>
          </p>
          <div className="m-auto flex w-full max-w-form flex-col gap-5 py-6 lg:py-6 lg:[@media(min-height:800px)]:py-10">
            {notice}
            <div>
              <span
                aria-hidden
                className="mb-5 hidden size-14 place-items-center rounded-full bg-white shadow-soft ring-1 ring-line lg:[@media(min-height:800px)]:grid"
              >
                <Image src="/logo-sporting241.png" alt="" width={40} height={40} className="size-10" />
              </span>
              <h1 className="h-section text-[clamp(2.5rem,1.8rem+2.4vw,3.5rem)]">{title}</h1>
              <TricolorRule />
              <p className="text-muted">{lead}</p>
            </div>
            {children}
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted lg:hidden">
              {other.question}
              <Link
                href={other.href}
                className="inline-flex min-h-11 items-center font-semibold text-royal underline underline-offset-4"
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
                className="inline-flex min-h-11 items-center gap-1.5 font-medium text-navy underline"
              >
                <Phone aria-hidden className="size-4" />
                {officialContact.phoneDisplay}
              </a>
            </p>
          </div>
        </div>
      </div>
    </PageEnter>
  );
}
