import { BrandLogo } from "@/components/app/brand-logo";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Stadium } from "@/components/ui/stadium";
import { sec_notFound } from "@/messages/sections/notFound";
import { sec_home } from "@/messages/sections/home";
import { PageEnter } from "@/components/app/page-enter";

const messages = { notFound: sec_notFound, home: sec_home } as const;

const t = messages.notFound;
export const metadata: Metadata = { title: t.title, robots: { index: false } };

/**
 * 404 in French on the night surface: the figure as on a scoreboard, then the ways back.
 * Also shown when someone asks for an event they have no right to see (existence is not revealed).
 */
export default function NotFound() {
  return (
    <PageEnter as="main" id="contenu" className="min-h-dvh">
      <Stadium className="flex min-h-dvh flex-col">
        <header className="relative z-10 px-5 pt-5 sm:px-8 sm:pt-7 lg:px-12">
          <Link href="/" className="flex min-h-11 items-center gap-3 self-start">
            <BrandLogo />
          </Link>
        </header>
        <div className="relative z-10 m-auto grid w-full max-w-4xl items-center gap-10 px-6 py-10 md:grid-cols-[auto_minmax(0,1fr)] md:gap-16">
          <p aria-hidden className="num-display justify-self-start text-[clamp(6rem,4rem+10vw,12rem)] text-lime">
            404
          </p>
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
