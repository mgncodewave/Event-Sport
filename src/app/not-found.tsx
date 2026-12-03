import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Bib, TricolorRule } from "@/components/ui/layout";
import { Stadium } from "@/components/ui/stadium";
import { TrackScene } from "@/components/ui/track-scene";
import { messages } from "@/messages/fr";
import { PageEnter } from "@/components/app/page-enter";

const t = messages.notFound;
export const metadata: Metadata = { title: t.title, robots: { index: false } };

/**
 * 404 in French, in the same blue frame as the sign-in screens: the bib reads 404, the track runs behind it.
 * Also shown when someone asks for an event they have no right to see (existence is not revealed).
 */
export default function NotFound() {
  return (
    <PageEnter as="main" id="contenu" className="min-h-dvh bg-royal p-2 sm:p-3">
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
            <Image src="/logo-sporting241.png" alt="" width={40} height={40} className="size-9 md:size-10" />
            <span className="font-display text-[1.65rem] leading-none font-extrabold tracking-wide uppercase md:text-3xl">
              {messages.app.name}
            </span>
          </Link>
        </header>
        <div className="relative z-10 m-auto grid w-full max-w-4xl items-center gap-10 px-6 py-10 md:grid-cols-[auto_minmax(0,1fr)] md:gap-16">
          <div data-allow-overflow className="justify-self-center">
            <Bib number="404" size="md" />
          </div>
          <div className="flex flex-col items-start">
            <h1 className="h-hero text-[clamp(3rem,1.5rem+5vw,5.5rem)]">{t.title}</h1>
            <TricolorRule onDark className="my-5 w-28" />
            <p className="max-w-md text-lg text-white/90">{t.lead}</p>
            <Button asChild className="mt-8">
              <Link href="/">{t.home}</Link>
            </Button>
          </div>
        </div>
      </Stadium>
    </PageEnter>
  );
}
