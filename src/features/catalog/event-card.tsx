import { ArrowRight, CalendarDays, MapPin, Ticket } from "lucide-react";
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
 * A published event as a ticket stub (DESIGN.md §3): the date set big like a scoreboard and the sport as a bib label,
 * then the name, the venue, the price and the seats. Flat plate, hairline border. The whole card is one link (the name).
 */
export function EventCard({ event, now }: { event: PublicEvent; now: Date }) {
  const availability = availabilityOf(event, now);
  const price = fromPrice(event, now);
  const left = seatsLeft(event, now);
  const start = firstStart(event);
  const stub = start ? dayAndMonth(start) : null;
  return (
    <li className="theme-night relative flex min-w-0 flex-col rounded-card border border-white/12 bg-surface text-white transition-colors hover:border-white/35 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-coral">
      <div className="flex items-start justify-between gap-3 border-b border-dashed border-white/20 px-5 pt-4 pb-3">
        <span aria-hidden className="flex items-baseline gap-2">
          {stub ? (
            <>
              <span className="num-display text-5xl text-lime">{stub.day}</span>
              <span className="bib-label text-coral">{stub.month}</span>
            </>
          ) : (
            <CalendarDays className="size-8 text-coral" />
          )}
        </span>
        <span className="bib-label rounded-tag bg-white/10 px-2 py-1">{event.sport}</span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h2 className="font-display text-xl leading-tight font-bold break-words">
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
            <ArrowRight className="size-4" />
          </span>
        </div>
      </div>
    </li>
  );
}
