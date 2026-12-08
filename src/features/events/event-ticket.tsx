import { CalendarDays } from "lucide-react";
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
 * An event as a ticket: date stub on the left, perforation, details on the right. The whole ticket is one link
 * (the name), so a finger or a click anywhere opens the event. Notches are a CSS mask (see `.ticket`); browsers
 * without mask support just show a plain rectangle.
 */
export function EventTicket({ event }: { event: EventTicketData }) {
  const stub = event.firstStart ? dayAndMonth(new Date(event.firstStart)) : null;
  return (
    <li className="ticket-wrap reveal group relative flex min-w-0 rounded-card transition-transform has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-coral motion-safe:hover:-translate-y-0.5">
      <div className="ticket flex w-full overflow-hidden rounded-card bg-surface text-ink">
        <div className="relative flex w-(--stub) shrink-0 flex-col items-center justify-center gap-1 bg-night px-2 py-6 text-white">
          <span
            aria-hidden
            className="absolute inset-y-0 left-0 w-1.5"
            style={{
              background:
                "linear-gradient(180deg, var(--color-green) 0 33.3%, var(--color-coral) 33.3% 66.6%, var(--color-lime) 66.6%)",
            }}
          />
          {stub ? (
            <>
              <span aria-hidden className="num-display text-5xl sm:text-6xl">
                {stub.day}
              </span>
              <span aria-hidden className="font-display text-xl font-extrabold tracking-wide text-coral uppercase">
                {stub.month}
              </span>
            </>
          ) : (
            <CalendarDays aria-hidden className="size-10 text-coral" strokeWidth={1.5} />
          )}
        </div>
        <span aria-hidden className="absolute inset-y-5 left-(--stub) border-l-2 border-dashed border-line" />
        <div className="flex min-w-0 flex-1 flex-col gap-3 p-4 pl-6 sm:p-5 sm:pl-7">
          <h2 className="text-lg leading-snug font-bold break-words text-ink">
            <Link
              href={event.href ?? `/staff/evenements/${event.id}`}
              className="underline decoration-forest/40 underline-offset-4 outline-none group-hover:decoration-forest after:absolute after:inset-0 after:content-['']"
            >
              {event.name}
            </Link>
          </h2>
          <p className="text-sm text-muted">{event.datesLabel}</p>
          {event.details}
          <div className="mt-auto flex flex-wrap gap-2">
            {event.badges ?? (
              <>
                <EventStatusBadge status={event.status} />
                <RegistrationBadge state={event.registration} />
              </>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}
