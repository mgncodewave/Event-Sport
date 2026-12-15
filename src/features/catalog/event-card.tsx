import { ArrowRight, CalendarDays, MapPin, Ticket, Trophy } from "lucide-react";
import Link from "next/link";
import { dayAndMonth, formatDay } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { sec_catalog } from "@/messages/sections/catalog";
import { AvailabilityBadge } from "./availability-badge";
import { availabilityOf, firstStart, fromPrice, lastEnd, seatsLeft } from "./availability";
import { eventPath } from "./share";
import type { PublicEvent } from "./types";

const messages = { catalog: sec_catalog } as const;

const t = messages.catalog.card;

/** "samedi 5 décembre", "du samedi 5 au dimanche 6 décembre" is too long for a card: first day and session count. */
function datesLabel(event: PublicEvent): string {
  const start = firstStart(event);
  if (!start) return t.datesToCome;
  const end = lastEnd(event);
  const sameDay = end && formatDay(end) === formatDay(start);
  const day = formatDay(start);
  return sameDay || event.sessions.length < 2 ? day : `${day} · ${t.sessions(event.sessions.length)}`;
}

/**
 * A published event as a rich card (D-107, brand board): a dark visual band with the diagonal brand strips, the sport
 * and the date, then the name, the venue, the price and the seats. The whole card is one link (the name).
 */
export function EventCard({ event, now }: { event: PublicEvent; now: Date }) {
  const availability = availabilityOf(event, now);
  const price = fromPrice(event, now);
  const left = seatsLeft(event, now);
  const start = firstStart(event);
  const stub = start ? dayAndMonth(start) : null;
  return (
    <li className="theme-night reveal group relative flex min-w-0 flex-col overflow-hidden rounded-[1.6rem] border border-white/10 bg-[#0f1f1a] text-white shadow-lift transition-transform duration-300 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-coral motion-safe:hover:-translate-y-1">
      <div className="relative h-36 overflow-hidden bg-[radial-gradient(80%_120%_at_90%_0%,rgb(184_242_59/0.28),transparent_60%),linear-gradient(150deg,#1b3a2e,#0b1714)]">
        {/* The stripes bleed on purpose: clipped by their own layer so the card's box keeps its width. */}
        <div aria-hidden className="absolute inset-0 overflow-hidden">
          <span className="absolute top-[62%] -left-10 h-7 w-[130%] -rotate-[14deg] bg-lime/90 transition-transform duration-500 motion-safe:group-hover:translate-x-3" />
          <span className="absolute top-[82%] -left-10 h-3 w-[130%] -rotate-[14deg] bg-coral" />
          <Trophy className="absolute -top-3 right-24 size-28 rotate-12 text-white/5" />
        </div>
        <span className="absolute top-4 left-4 inline-flex items-center rounded-full bg-white/12 px-3 py-1 text-sm font-bold tracking-wide uppercase backdrop-blur">
          {event.sport}
        </span>
        <span
          aria-hidden
          className="absolute top-3 right-3 flex min-w-16 flex-col items-center rounded-2xl border border-white/15 bg-night/80 px-3 py-2 backdrop-blur"
        >
          {stub ? (
            <>
              <span className="num-display text-3xl text-lime">{stub.day}</span>
              <span className="text-sm font-bold tracking-wide text-coral uppercase">{stub.month}</span>
            </>
          ) : (
            <CalendarDays className="size-7 text-coral" />
          )}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h2 className="font-display text-xl leading-tight font-bold break-words uppercase">
          <Link href={eventPath(event.slug)} className="outline-none after:absolute after:inset-0 after:content-['']">
            {event.name}
          </Link>
        </h2>
        <p className="text-sm text-white/85 first-letter:uppercase">{datesLabel(event)}</p>
        <ul className="flex flex-col gap-1.5 text-sm text-white/90">
          {event.venue && (
            <li className="flex items-start gap-2">
              <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-lime" />
              <span className="min-w-0 break-words">{event.venue}</span>
            </li>
          )}
          {price !== null && (
            <li className="flex items-start gap-2">
              <Ticket aria-hidden className="mt-0.5 size-4 shrink-0 text-lime" />
              <span>
                {t.from} <strong>{price === 0 ? t.free : formatFcfa(price)}</strong>
                {availability === "open" && (
                  <span className="text-white/85"> · {left > 0 ? t.placesLeft(left) : t.noPlace}</span>
                )}
              </span>
            </li>
          )}
        </ul>
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <AvailabilityBadge availability={availability} />
          <span aria-hidden className="inline-flex items-center gap-1.5 text-sm font-bold text-lime">
            {t.cta}
            <ArrowRight className="size-4 transition-transform motion-safe:group-hover:translate-x-1" />
          </span>
        </div>
      </div>
    </li>
  );
}
