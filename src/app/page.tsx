import {
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Handshake,
  QrCode,
  Smartphone,
  Trophy,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import { PageEnter } from "@/components/app/page-enter";
import { PublicFooter } from "@/components/app/public-footer";
import { PublicHeader } from "@/components/app/public-header";
import {
  CaseStudies,
  Contact,
  Faq,
  FeatureBand,
  HomeJsonLd,
  Reviews,
  SectionHead,
  Team,
} from "@/components/site/home-sections";
import { cn } from "@/lib/cn";
import { publicEnv } from "@/lib/env";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/layout";
import { SportScene } from "@/components/ui/sport-scene";
import { Stadium } from "@/components/ui/stadium";
import { BrandStrips, PhoneTicket } from "@/components/site/phone-ticket";
import { officialContact } from "@/config/contact";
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
const stepIcons = [ClipboardCheck, Smartphone, QrCode] as const;
const NEXT_EVENTS = 3;

export const metadata: Metadata = {
  title: { absolute: `${messages.app.name} · Événements sportifs à Libreville` },
  description: t.metaDescription,
  alternates: { canonical: "/" },
};

/**
 * The hero picture (D-107, brand board): the phone with a real QR ticket in front of the diagonal brand strips, with
 * two glass cards overlapping the panel (what the platform does, in one picture). With `heroPhoto` set
 * (src/config/site.ts), the photo fills the panel behind the phone and is loaded first (LCP).
 */
function HeroArt({ target }: { target: string }) {
  return (
    <div className="relative isolate mx-auto w-full max-w-xl lg:max-w-none">
      <div className="relative min-h-[34rem] overflow-hidden rounded-[2rem] border border-white/10 bg-[radial-gradient(90%_70%_at_70%_20%,rgb(184_242_59/0.25),transparent_60%),linear-gradient(160deg,#13241f,#050d0b)] shadow-lift">
        {heroPhoto ? (
          <Image
            src={heroPhoto.src}
            alt={heroPhoto.alt}
            width={heroPhoto.width}
            height={heroPhoto.height}
            priority
            sizes="(min-width: 1024px) 40vw, 90vw"
            className="absolute inset-0 size-full object-cover opacity-70"
          />
        ) : null}
        <BrandStrips />
        <div className="absolute inset-0 grid place-items-center">
          <div className="motion-safe:animate-[float-slow_7s_ease-in-out_infinite_alternate]">
            <PhoneTicket target={target} className="rotate-[-4deg]" />
          </div>
        </div>
      </div>
      <div
        aria-hidden
        className="absolute top-10 -left-4 flex items-center gap-3 rounded-2xl border border-white/15 bg-night/80 px-4 py-3 shadow-lift backdrop-blur-md lg:-left-10"
      >
        <span className="grid size-10 place-items-center rounded-full bg-green">
          <CheckCircle2 className="size-6" />
        </span>
        <span className="leading-tight">
          <span className="block font-bold">{t.cards.payment.title}</span>
          <span className="block text-sm text-white/90">{t.cards.payment.text}</span>
        </span>
      </div>
      <div
        aria-hidden
        className="absolute -right-4 bottom-10 flex items-center gap-3 rounded-2xl border border-white/15 bg-night/80 px-4 py-3 shadow-lift backdrop-blur-md lg:-right-6"
      >
        <span className="grid size-10 place-items-center rounded-full bg-lime text-night">
          <QrCode className="size-6" />
        </span>
        <span className="leading-tight">
          <span className="block font-bold">{t.cards.ticket.title}</span>
          <span className="block text-sm text-white/90">{t.cards.ticket.text}</span>
        </span>
      </div>
    </div>
  );
}

/** Phone version of the hero picture: the phone over the strips, short enough to keep the call to action in view. */
function HeroArtCompact({ target }: { target: string }) {
  return (
    <div
      aria-hidden
      className="relative mt-10 h-80 w-full overflow-hidden rounded-[1.75rem] border border-white/10 bg-[linear-gradient(160deg,#13241f,#050d0b)] shadow-lift md:hidden"
    >
      <BrandStrips />
      <div className="absolute inset-x-0 top-6 flex justify-center">
        <div className="origin-top scale-[0.78]">
          <PhoneTicket target={target} className="rotate-[-4deg]" />
        </div>
      </div>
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
    <p className="glass mt-6 flex items-center gap-3 px-4 py-3 text-sm text-white/90">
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
    <section aria-hidden className="page-wide pb-8 md:pb-12">
      <ul className="grid grid-cols-3 gap-3 sm:gap-4">
        {[t.stats.open, t.stats.sports, t.stats.participants].map((label) => (
          <li key={label} className="glass flex flex-col items-center gap-1 px-2 py-4 text-center md:py-6">
            <span className="size-5" />
            <span className="num-display text-5xl text-white/30 md:text-6xl">-</span>
            <span className="text-sm text-white/85 md:text-base">{label}</span>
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
    { label: t.stats.open, value: stats.eventsOpen, icon: Trophy },
    { label: t.stats.sports, value: stats.sports, icon: ClipboardCheck },
    { label: t.stats.participants, value: stats.participants, icon: Users },
  ].filter((tile) => tile.value > 0);
  if (tiles.length === 0) return null;
  return (
    <section aria-label={t.stats.label} className="page-wide pb-8 md:pb-12">
      <ul className="grid gap-3 sm:gap-4" style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}>
        {tiles.map(({ label, value, icon: Icon }) => (
          <li key={label} className="glass reveal flex flex-col items-center gap-1 px-2 py-4 text-center md:py-6">
            <Icon aria-hidden className="size-5 text-coral" />
            <span className="num-display text-5xl text-white md:text-6xl">{value}</span>
            <span className="text-sm text-white/85 md:text-base">{label}</span>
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
        index={2}
        eyebrow={t.eyebrows.events}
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
        <div className="flex flex-col items-start gap-5 rounded-[1.75rem] border border-dashed border-white/25 bg-white/5 p-6 sm:flex-row sm:items-center md:p-8">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-lime/15 text-lime">
            <CalendarClock aria-hidden className="size-7" />
          </span>
          <p className="flex-1 text-lg text-white/90">
            {events === null ? messages.catalog.unavailable : t.next.empty}
          </p>
        </div>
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

/** Partners from `src/config/partners.ts`; an invitation while the list is empty (no invented logos). */
function Partners({ index }: { index: number }) {
  return (
    <section aria-labelledby="partenaires" className="flex flex-col">
      <SectionHead id="partenaires" index={index} eyebrow={t.eyebrows.partners} title={t.partners.title} />
      {partners.length === 0 ? (
        <div className="flex flex-1 flex-col justify-between gap-6 rounded-[1.75rem] border border-white/12 bg-white/5 p-6 md:p-8">
          <Handshake aria-hidden className="size-14 text-coral" strokeWidth={1.5} />
          <p className="text-lg text-white/90">{t.partners.empty}</p>
          <Button asChild variant="light" className="w-fit">
            <a href={`mailto:${officialContact.email}?subject=${encodeURIComponent(t.partners.ctaSubject)}`}>
              {t.partners.cta}
            </a>
          </Button>
        </div>
      ) : (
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
              <li key={partner.name} className="grid min-h-20 place-items-center rounded-card bg-surface px-5 py-3">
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
      )}
    </section>
  );
}

/** S01 Accueil: hero, live figures, how it works, next events, case studies, reviews, team, partners, FAQ, contact. */
export default async function HomePage() {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const eventsUrl = `${publicEnv().NEXT_PUBLIC_APP_URL.replace(/\/+$/, "")}/evenements`;
  return (
    <PageEnter className="min-h-dvh bg-forest p-2 sm:p-3">
      <Stadium className="flex min-h-[calc(100dvh-1rem)] flex-col rounded-[1.75rem] sm:min-h-[calc(100dvh-1.5rem)] sm:rounded-[2.25rem]">
        <SportScene net />
        <PublicHeader current="home" tone="clear" logoAlt={t.logoAlt} />
        <main id="contenu" className="flex-1">
          <div className="page-wide grid items-center gap-10 py-8 md:py-12 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-12 lg:py-14">
            <div className="flex flex-col items-start">
              <h1 className="h-hero text-[clamp(2.5rem,1rem+6.6vw,5rem)] lg:text-[clamp(3rem,0.4rem+4.4vw,4.6rem)]">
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
              <HeroArtCompact target={eventsUrl} />
            </div>
            <div data-allow-overflow className="hidden md:block">
              <HeroArt target={eventsUrl} />
            </div>
          </div>

          <Suspense fallback={<StatsFallback />}>
            <Stats />
          </Suspense>

          <section id="comment" aria-labelledby="comment-titre" className="page-wide scroll-mt-6 pb-10 md:pb-14">
            <SectionHead id="comment-titre" index={1} eyebrow={t.eyebrows.how} title={t.stepsTitle} />
            <ol className="grid gap-4 md:grid-cols-3">
              {t.steps.map((step, index) => {
                const Icon = stepIcons[index] ?? QrCode;
                const first = index === 0;
                return (
                  <li
                    key={step.title}
                    className={cn(
                      "lift reveal relative flex min-h-56 flex-col overflow-hidden rounded-[1.75rem] p-6 md:min-h-72 md:p-7",
                      first ? "bg-lime text-night shadow-glow" : "border border-white/12 bg-white/5",
                    )}
                  >
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
                    >
                      <span
                        className={cn(
                          "num-display absolute -right-2 -bottom-8 text-[9rem] leading-none md:text-[11rem]",
                          first ? "text-night/10" : "text-white/[0.06]",
                        )}
                      >
                        {index + 1}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "grid size-14 place-items-center rounded-2xl",
                        first ? "bg-night text-lime" : "bg-lime/15 text-lime",
                      )}
                    >
                      <Icon aria-hidden className="size-7" />
                    </span>
                    <p
                      className={cn(
                        "mt-auto pt-8 text-sm font-bold tracking-[0.14em] uppercase",
                        first ? "text-night" : "text-coral",
                      )}
                    >
                      {t.stepLabel(index + 1)}
                    </p>
                    <p className="mt-1 font-display text-2xl font-bold uppercase md:text-3xl">{step.title}</p>
                    <p className={cn("mt-2", first ? "text-night" : "text-white/90")}>{step.text}</p>
                  </li>
                );
              })}
            </ol>
          </section>

          <FeatureBand />

          <Suspense fallback={<NextEventsFallback />}>
            <NextEvents />
          </Suspense>

          <CaseStudies />
          <div className="page-wide grid gap-10 pb-14 md:pb-20 lg:grid-cols-2 lg:gap-8">
            <Reviews index={4} />
            <Partners index={5} />
          </div>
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
