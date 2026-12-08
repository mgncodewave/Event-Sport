import { MapPin, Ticket } from "lucide-react";
import { formatDay } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { messages } from "@/messages/fr";
import { EventTicket } from "@/features/events/event-ticket";
import { AvailabilityBadge } from "./availability-badge";
import { availabilityOf, firstStart, fromPrice, lastEnd, seatsLeft } from "./availability";
import { eventPath } from "./share";
import type { PublicEvent } from "./types";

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

/** A published event as a ticket (S01 next events, S02 list). The whole ticket is one link to the event page. */
export function EventCard({ event, now }: { event: PublicEvent; now: Date }) {
  const availability = availabilityOf(event, now);
  const price = fromPrice(event, now);
  const left = seatsLeft(event, now);
  const start = firstStart(event);
  return (
    <EventTicket
      event={{
        id: event.id,
        name: event.name,
        status: "public",
        registration: availability === "soon" ? "not_open" : availability === "closed" ? "closed" : "open",
        firstStart: start ? start.toISOString() : null,
        datesLabel: datesLabel(event),
        href: eventPath(event.slug),
        details: (
          <ul className="flex flex-col gap-1 text-sm">
            {event.venue && (
              <li className="flex items-start gap-1.5">
                <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-forest" />
                <span className="min-w-0 break-words">{event.venue}</span>
              </li>
            )}
            {price !== null && (
              <li className="flex items-start gap-1.5">
                <Ticket aria-hidden className="mt-0.5 size-4 shrink-0 text-forest" />
                <span>
                  {t.from} <strong>{price === 0 ? t.free : formatFcfa(price)}</strong>
                  {availability === "open" && (
                    <span className="text-muted"> · {left > 0 ? t.placesLeft(left) : t.noPlace}</span>
                  )}
                </span>
              </li>
            )}
          </ul>
        ),
        badges: (
          <>
            <span className="inline-flex items-center rounded-full bg-ink px-2.5 py-0.5 text-xs leading-6 font-bold whitespace-nowrap text-paper">
              {event.sport}
            </span>
            <AvailabilityBadge availability={availability} />
          </>
        ),
      }}
    />
  );
}
