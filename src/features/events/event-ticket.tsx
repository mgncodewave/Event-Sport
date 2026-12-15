import { ArrowRight, CalendarDays } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { dayAndMonth } from "@/lib/dates";
import { EventStatusBadge, RegistrationBadge } from "./event-badges";
import type { EventStatus, RegistrationState } from "./status";

export interface EventTicketData {
  id: string;
  name: string;
  status: EventStatus;
  registration: RegistrationState;
  /** ISO instant of the first session, or null while no session is entered. */
  firstStart: string | null;
  datesLabel: string;
  /** Where the ticket leads. Default: the back-office page of the event. */
  href?: string;
  /** Lines between the dates and the badges (public site: venue, price, seats). */
  details?: ReactNode;
  /** Replaces the status and registration badges (public site: sport and availability). */
  badges?: ReactNode;
}

/**
 * An event of the back-office as a ticket stub, like the public cards: the date set big like a scoreboard above a
 * dashed tear line, then the name, the dates and the badges. The whole card is one link (the name).
 */
export function EventTicket({ event }: { event: EventTicketData }) {
  const stub = event.firstStart ? dayAndMonth(new Date(event.firstStart)) : null;
  return (
    <li className="relative flex min-w-0 flex-col rounded-card border border-white/12 bg-surface text-white transition-colors hover:border-white/35 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-coral">
      <div aria-hidden className="flex items-baseline gap-2 border-b border-dashed border-white/20 px-5 pt-4 pb-3">
        {stub ? (
          <>
            <span className="num-display text-5xl text-lime">{stub.day}</span>
            <span className="bib-label text-coral">{stub.month}</span>
          </>
        ) : (
          <CalendarDays className="size-8 text-coral" />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-5">
        <h2 className="font-display text-xl leading-tight font-bold break-words">
          <Link
            href={event.href ?? `/staff/evenements/${event.id}`}
            className="outline-none after:absolute after:inset-0 after:content-['']"
          >
            {event.name}
          </Link>
        </h2>
        <p className="text-sm text-white/85 first-letter:uppercase">{event.datesLabel}</p>
        {event.details}
        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
          {event.badges ?? (
            <>
              <EventStatusBadge status={event.status} />
              <RegistrationBadge state={event.registration} />
            </>
          )}
          <ArrowRight aria-hidden className="ml-auto size-5 text-lime" />
        </div>
      </div>
    </li>
  );
}
