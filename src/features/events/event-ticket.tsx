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
 * An event of the back-office as a rich card (D-107, like the public cards): a dark visual band with the diagonal
 * brand strips and the date chip, then the name, the dates and the badges. The whole card is one link (the name).
 */
export function EventTicket({ event }: { event: EventTicketData }) {
  const stub = event.firstStart ? dayAndMonth(new Date(event.firstStart)) : null;
  return (
    <li className="reveal group relative flex min-w-0 flex-col overflow-hidden rounded-[1.6rem] border border-white/10 bg-[#0f1f1a] text-white shadow-lift transition-transform duration-300 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-coral motion-safe:hover:-translate-y-1">
      <div
        aria-hidden
        className="relative h-20 overflow-hidden bg-[radial-gradient(80%_120%_at_90%_0%,rgb(184_242_59/0.26),transparent_60%),linear-gradient(150deg,#1b3a2e,#0b1714)] sm:h-28"
      >
        <span className="absolute top-[58%] -left-10 h-6 w-[130%] -rotate-[12deg] bg-lime/90 transition-transform duration-500 motion-safe:group-hover:translate-x-3" />
        <span className="absolute top-[80%] -left-10 h-2.5 w-[130%] -rotate-[12deg] bg-coral" />
        <span className="absolute top-3 right-3 flex min-w-16 flex-col items-center rounded-2xl border border-white/15 bg-night/85 px-3 py-2">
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
          <ArrowRight
            aria-hidden
            className="ml-auto size-5 text-lime transition-transform motion-safe:group-hover:translate-x-1"
          />
        </div>
      </div>
    </li>
  );
}
