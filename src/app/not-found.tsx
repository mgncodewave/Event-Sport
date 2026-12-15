import { BrandLogo } from "@/components/app/brand-logo";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Bib } from "@/components/ui/layout";
import { Stadium } from "@/components/ui/stadium";
import { TrackScene } from "@/components/ui/track-scene";
import { sec_notFound } from "@/messages/sections/notFound";
import { sec_home } from "@/messages/sections/home";
import { PageEnter } from "@/components/app/page-enter";

const messages = { notFound: sec_notFound, home: sec_home } as const;

const t = messages.notFound;
export const metadata: Metadata = { title: t.title, robots: { index: false } };

/**
 * 404 in French, in the same green frame as the sign-in screens: the bib reads 404, the track runs behind it.
 * Also shown when someone asks for an event they have no right to see (existence is not revealed).
 */
export default function NotFound() {
  return (
    <PageEnter as="main" id="contenu" className="min-h-dvh bg-forest p-2 sm:p-3">
      <Stadium
        sports="over-track"
        className="flex min-h-[calc(100dvh-1rem)] flex-col rounded-[1.75rem] sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-[2.25rem]"
      >
        <TrackScene />
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-night via-night/80 to-transparent"
        />
        <header className="relative z-10 px-5 pt-5 sm:px-8 sm:pt-7 lg:px-12">
          <Link href="/" className="flex min-h-11 items-center gap-3 self-start">
            <BrandLogo />
          </Link>
        </header>
        <div className="relative z-10 m-auto grid w-full max-w-4xl items-center gap-10 px-6 py-10 md:grid-cols-[auto_minmax(0,1fr)] md:gap-16">
          <div data-allow-overflow className="justify-self-center">
            <Bib number="404" size="md" />
          </div>
          <div className="flex flex-col items-start">
            <h1 className="h-hero text-[clamp(2.2rem,1.2rem+3.6vw,4rem)]">{t.title}</h1>
            <p className="mt-5 max-w-md text-lg text-white/90">{t.lead}</p>
            <p className="mt-2 max-w-md text-white/85">{t.hint}</p>
            <Button asChild size="lg" className="mt-8">
              <Link href="/">{t.home}</Link>
            </Button>
            <nav aria-label={t.links} className="mt-6">
              <ul className="flex flex-wrap gap-x-5 gap-y-1">
                {[
                  { href: "/evenements", label: messages.home.nav.events },
                  { href: "/#faq", label: messages.home.nav.faq },
                  { href: "/#contact", label: messages.home.nav.contact },
                ].map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="inline-flex min-h-11 items-center underline underline-offset-4">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      </Stadium>
    </PageEnter>
  );
}
