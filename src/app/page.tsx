import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageEnter } from "@/components/app/page-enter";
import { PublicFooter } from "@/components/app/public-footer";
import { PublicHeader } from "@/components/app/public-header";
import { CaseStudies, Contact, Faq, HomeJsonLd, Reviews, SectionHead, Team } from "@/components/site/home-sections";
import { publicEnv } from "@/lib/env";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/layout";
import { Stadium } from "@/components/ui/stadium";
import { PhoneTicket } from "@/components/site/phone-ticket";
import { partners } from "@/config/partners";
import { heroPhoto } from "@/config/site";
import { availabilityOf } from "@/features/catalog/availability";
import { EventCard } from "@/features/catalog/event-card";
import { sortEvents } from "@/features/catalog/filters";
import { log } from "@/lib/log";
import { loadCatalog, loadPublicStats } from "@/server/catalog/queries";
import { sec_home } from "@/messages/sections/home";
import { sec_app } from "@/messages/sections/app";
import { sec_catalog } from "@/messages/sections/catalog";

const messages = { home: sec_home, app: sec_app, catalog: sec_catalog } as const;

const t = messages.home;
const NEXT_EVENTS = 3;

export const metadata: Metadata = {
  title: { absolute: `${messages.app.name} · Événements sportifs à Libreville` },
  description: t.metaDescription,
  alternates: { canonical: "/" },
};

/**
 * The hero picture: the phone with a real QR ticket (it leads to the list of events) on a flat pine panel with the
 * still track lanes. With `heroPhoto` set (src/config/site.ts), the organizer's photo fills the panel and loads first.
 */
function HeroArt({ target }: { target: string }) {
  return (
    <div
      className={`grid min-h-[32rem] place-items-center overflow-hidden rounded-card bg-pine ${heroPhoto ? "relative isolate" : "lanes"}`}
    >
      {heroPhoto ? (
        <Image
          src={heroPhoto.src}
          alt={heroPhoto.alt}
          width={heroPhoto.width}
          height={heroPhoto.height}
          priority
          sizes="(min-width: 1024px) 40vw, 90vw"
          className="absolute inset-0 -z-10 size-full object-cover opacity-60"
        />
      ) : null}
      <PhoneTicket target={target} className="rotate-[-4deg]" />
    </div>
  );
}

/** A failed read must not take the whole home page down: the section disappears (or says so) and the error is logged. */
async function safely<T>(read: () => Promise<T>): Promise<T | null> {
  // Never read the database while the site is being built: the build has no network, and what it read would be stale.
  await connection();
  try {
    return await read();
  } catch (error) {
    log.error("home_data_unavailable", { reason: error instanceof Error ? error.message.slice(0, 60) : "unknown" });
    return null;
  }
}

/** What is open right now, in one sentence, from the database. Honest when nothing is open. */
async function LiveStatus() {
  const stats = await safely(loadPublicStats);
  if (!stats) return null;
  return (
    <p className="mt-6 flex items-center gap-3 text-white/90">
      <span
        aria-hidden
        className={`size-2.5 shrink-0 rounded-full ${stats.eventsOpen > 0 ? "bg-green" : "bg-coral"}`}
      />
      {stats.eventsOpen > 0 ? t.live.open(stats.eventsOpen) : t.live.none}
    </p>
  );
}

function LiveStatusFallback() {
  return <Skeleton onDark className="mt-6 h-12 w-full max-w-sm" />;
}

/** Same board while the counters load, so the sections below do not jump when they arrive (CLS, E6). */
function StatsFallback() {
  return (
    <section aria-hidden className="page-wide pb-12 md:pb-16">
      <ul className="scoreboard">
        {[t.stats.open, t.stats.sports, t.stats.participants].map((label) => (
          <li key={label}>
            <span className="num-display text-5xl text-white/30 md:text-6xl">-</span>
            <span className="text-white/85">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Counters counted by the database, as a scoreboard. A counter at zero is not shown (nothing invented). */
async function Stats() {
  const stats = await safely(loadPublicStats);
  if (!stats) return null;
  const tiles = [
    { label: t.stats.open, value: stats.eventsOpen },
    { label: t.stats.sports, value: stats.sports },
    { label: t.stats.participants, value: stats.participants },
  ].filter((tile) => tile.value > 0);
  if (tiles.length === 0) return null;
  return (
    <section aria-label={t.stats.label} className="page-wide pb-12 md:pb-16">
      <ul className="scoreboard">
        {tiles.map(({ label, value }) => (
          <li key={label}>
            <span className="num-display text-5xl text-lime md:text-6xl">{value}</span>
            <span className="text-white/85">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The next events people can still join (open, or opening soon), nearest first. */
async function NextEvents() {
  const events = await safely(loadCatalog); // request time only (see `safely`), and so is the clock below
  const now = new Date();
  const upcoming = sortEvents(
    (events ?? []).filter((event) => {
      const availability = availabilityOf(event, now);
      return availability === "open" || availability === "soon";
    }),
    now,
  );
  const shown = upcoming.slice(0, NEXT_EVENTS);
  return (
    <section aria-labelledby="prochains" className="page-wide pb-14 md:pb-20">
      <SectionHead
        id="prochains"
        title={t.next.title}
        action={
          upcoming.length > shown.length ? (
            <Button asChild variant="light">
              <Link href="/evenements">{t.next.all}</Link>
            </Button>
          ) : undefined
        }
      />
      {shown.length === 0 ? (
        <p className="max-w-2xl text-lg text-white/90">
          {events === null ? messages.catalog.unavailable : t.next.empty}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((event) => (
            <EventCard key={event.id} event={event} now={now} />
          ))}
        </ul>
      )}
    </section>
  );
}

function NextEventsFallback() {
  return (
    <section aria-hidden className="page-wide pb-10 md:pb-14">
      <Skeleton onDark className="h-10 w-64" />
      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} onDark className="h-44" />
        ))}
      </div>
    </section>
  );
}

/** Partners from `src/config/partners.ts`. Nothing is shown while the list is empty (no invented logos). */
function Partners() {
  if (partners.length === 0) return null;
  return (
    <section aria-labelledby="partenaires" className="page-wide pb-14 md:pb-20">
      <SectionHead id="partenaires" title={t.partners.title} />
      <ul className="flex flex-wrap items-center gap-4">
        {partners.map((partner) => {
          const logo = (
            <Image
              src={partner.logo}
              alt={partner.name}
              width={partner.width}
              height={partner.height}
              className="h-12 w-auto object-contain md:h-14"
            />
          );
          return (
            <li key={partner.name} className="grid min-h-20 place-items-center rounded-card bg-white px-5 py-3">
              {partner.href ? (
                <a
                  href={partner.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center"
                >
                  {logo}
                </a>
              ) : (
                logo
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** S01 Accueil: hero, live figures, how it works, next events, case studies, reviews, team, partners, FAQ, contact. */
export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const eventsUrl = `${publicEnv().NEXT_PUBLIC_APP_URL.replace(/\/+$/, "")}/evenements`;
  return (
    <PageEnter>
      <Stadium className="flex min-h-dvh flex-col">
        <PublicHeader current="home" tone="clear" logoAlt={t.logoAlt} />
        <main id="contenu" className="flex-1">
          <div className="page-wide grid items-center gap-10 py-8 md:py-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-12 lg:py-16">
            <div className="flex flex-col items-start">
              <h1 className="h-hero">
                {t.headline.map((line, i) => (
                  <span key={line} className={i === t.headline.length - 1 ? "block text-lime" : "block"}>
                    {line}
                  </span>
                ))}
              </h1>
              <p className="mt-6 max-w-lg text-lg text-white/90 md:text-xl">{t.lead}</p>
              <Suspense fallback={<LiveStatusFallback />}>
                <LiveStatus />
              </Suspense>
              {/* On a phone the same action lives in the bottom action bar, always in reach: not shown twice. */}
              <div className="mt-8 hidden md:block">
                <Button asChild size="lg">
                  <Link href="/evenements">{t.cta}</Link>
                </Button>
              </div>
            </div>
            <div aria-hidden className="hidden md:block">
              <HeroArt target={eventsUrl} />
            </div>
          </div>

          <Suspense fallback={<StatsFallback />}>
            <Stats />
          </Suspense>

          <section id="comment" aria-labelledby="comment-titre" className="page-wide scroll-mt-6 pb-14 md:pb-20">
            <SectionHead id="comment-titre" title={t.stepsTitle} />
            <ol className="grid gap-6 md:grid-cols-3 md:gap-8">
              {t.steps.map((step, index) => (
                <li key={step.title} className="flex gap-4 md:flex-col md:gap-3">
                  <span aria-hidden className="num-display w-10 shrink-0 text-5xl text-lime md:text-6xl">
                    {index + 1}
                  </span>
                  <div>
                    <p className="sr-only">{t.stepLabel(index + 1)}</p>
                    <p className="font-display text-xl font-bold md:text-2xl">{step.title}</p>
                    <p className="mt-1 text-white/90">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <Suspense fallback={<NextEventsFallback />}>
            <NextEvents />
          </Suspense>

          <CaseStudies />
          <Reviews />
          <Partners />
          <Team />
          <Faq />
          <Contact />
        </main>
        <HomeJsonLd baseUrl={publicEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "")} nonce={nonce} />
        <PublicFooter tone="overlay" />
      </Stadium>
    </PageEnter>
  );
}
