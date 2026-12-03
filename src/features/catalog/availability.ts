import { registrationState } from "@/features/events/status";
import type { Availability, PublicCategory, PublicEvent } from "./types";

/** Instant of the first session, or null while there is none. */
export function firstStart(event: PublicEvent): Date | null {
  const starts = event.sessions.map((s) => s.startsAt).sort();
  return starts[0] ? new Date(starts[0]) : null;
}

/** End of the last session, or null while there is none. */
export function lastEnd(event: PublicEvent): Date | null {
  const ends = event.sessions.map((s) => s.endsAt).sort();
  const last = ends[ends.length - 1];
  return last ? new Date(last) : null;
}

/** Registration window of an event (RG-06): TypeScript twin of `event_registration_state()`, same rules. */
export function windowOf(event: PublicEvent) {
  return {
    status: "public" as const,
    registrationOpensAt: event.registrationOpensAt ? new Date(event.registrationOpensAt) : null,
    registrationClosesAt: event.registrationClosesAt ? new Date(event.registrationClosesAt) : null,
    registrationOverrideUntil: event.registrationOverrideUntil ? new Date(event.registrationOverrideUntil) : null,
    firstSessionStart: firstStart(event),
  };
}

/**
 * Instant when registrations close for the whole event: the closing date (or the first session when none is set),
 * pushed back by a waiver of the manager. Null when nothing is known yet.
 */
export function closingInstant(event: PublicEvent): Date | null {
  const window = windowOf(event);
  const times = [window.registrationClosesAt ?? window.firstSessionStart, window.registrationOverrideUntil].filter(
    (d): d is Date => d !== null,
  );
  return times.length > 0 ? new Date(Math.max(...times.map((d) => d.getTime()))) : null;
}

export type CategoryAvailability = "open" | "full" | "closed";

/** One category: full when no seat is left, closed when its own deadline has passed (M03-03). */
export function categoryAvailability(category: PublicCategory, now: Date): CategoryAvailability {
  if (category.registrationDeadline && now >= new Date(category.registrationDeadline)) return "closed";
  return category.remaining > 0 ? "open" : "full";
}

/**
 * The state of an event for a visitor. The registration window decides first (not yet open, closed); inside it,
 * the event is "open" while one category can still take someone, "full" when the only categories left are full, and
 * "closed" when every category has passed its own deadline.
 */
export function availabilityOf(event: PublicEvent, now: Date): Availability {
  const state = registrationState(windowOf(event), now);
  if (state === "not_open") return "soon";
  if (state !== "open") return "closed";
  const states = event.categories.map((c) => categoryAvailability(c, now));
  if (states.includes("open")) return "open";
  if (states.includes("full")) return "full";
  return "closed";
}

/** Cheapest price among the categories that can still take someone (or among all of them when none can). */
export function fromPrice(event: PublicEvent, now: Date): number | null {
  const open = event.categories.filter((c) => categoryAvailability(c, now) === "open");
  const pool = open.length > 0 ? open : event.categories;
  if (pool.length === 0) return null;
  return Math.min(...pool.map((c) => c.priceFcfa));
}

/** Seats left over the categories still open. */
export function seatsLeft(event: PublicEvent, now: Date): number {
  return event.categories
    .filter((c) => categoryAvailability(c, now) === "open")
    .reduce((sum, c) => sum + c.remaining, 0);
}
