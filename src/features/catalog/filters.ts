import { isCalendarDate, librevilleDay } from "@/lib/dates";
import { availabilityOf, firstStart, lastEnd } from "./availability";
import { availabilities, type Availability, type PublicEvent } from "./types";

export const PAGE_SIZE = 9;
const MAX_TEXT = 60;
const MAX_PAGE = 500;

/** Filters of the events list (S02), read from the URL. Empty string / null = filter not applied. */
export interface CatalogFilters {
  q: string;
  sport: string;
  city: string;
  /** Calendar days "YYYY-MM-DD" (Libreville). */
  from: string;
  to: string;
  age: number | null;
  availability: Availability | "";
  page: number;
}

export const emptyFilters: CatalogFilters = {
  q: "",
  sport: "",
  city: "",
  from: "",
  to: "",
  age: null,
  availability: "",
  page: 1,
};

type RawParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");

/** Free text from the URL: trimmed, single spaces, no control characters, bounded. */
function cleanText(value: string): string {
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TEXT);
}

/** Lower case without accents, so "Brazzaville" matches "brazzaville" and "Éveil" matches "eveil". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Anything unusable is ignored (never an error page): the visitor just sees the unfiltered list. */
export function parseFilters(raw: RawParams): CatalogFilters {
  const from = first(raw.du).trim();
  const to = first(raw.au).trim();
  const ageText = first(raw.age).trim();
  const age = /^\d{1,2}$/.test(ageText) ? Number(ageText) : null;
  const availability = first(raw.dispo).trim();
  const pageText = first(raw.page).trim();
  const page = /^\d{1,3}$/.test(pageText) ? Math.min(Math.max(Number(pageText), 1), MAX_PAGE) : 1;
  return {
    q: cleanText(first(raw.q)),
    sport: cleanText(first(raw.sport)),
    city: cleanText(first(raw.lieu)),
    from: isCalendarDate(from) ? from : "",
    to: isCalendarDate(to) ? to : "",
    age,
    availability: (availabilities as readonly string[]).includes(availability) ? (availability as Availability) : "",
    page,
  };
}

/** Number of filters applied (the page number is not a filter). */
export function activeFilterCount(filters: CatalogFilters): number {
  return (
    [filters.q, filters.sport, filters.city, filters.from, filters.to, filters.availability].filter(Boolean).length +
    (filters.age === null ? 0 : 1)
  );
}

/** Query string of a set of filters (URL names are French, like the pages). Defaults are left out. */
export function toSearchString(filters: CatalogFilters, overrides: Partial<CatalogFilters> = {}): string {
  const f = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (f.q) params.set("q", f.q);
  if (f.sport) params.set("sport", f.sport);
  if (f.city) params.set("lieu", f.city);
  if (f.from) params.set("du", f.from);
  if (f.to) params.set("au", f.to);
  if (f.age !== null) params.set("age", String(f.age));
  if (f.availability) params.set("dispo", f.availability);
  if (f.page > 1) params.set("page", String(f.page));
  const text = params.toString();
  return text ? `?${text}` : "";
}

function matchesDates(event: PublicEvent, from: string, to: string): boolean {
  if (!from && !to) return true;
  const start = firstStart(event);
  const end = lastEnd(event);
  if (!start || !end) return false; // no date yet: shown only without a date filter
  const firstDay = librevilleDay(start);
  const lastDay = librevilleDay(end);
  return (!to || firstDay <= to) && (!from || lastDay >= from);
}

function matchesAge(event: PublicEvent, age: number): boolean {
  return event.categories.some((c) => age >= c.ageMin && (c.ageMax === null || age <= c.ageMax));
}

/** Keeps the events that satisfy every filter (the page number is applied by `paginate`). */
export function filterEvents(events: readonly PublicEvent[], filters: CatalogFilters, now: Date): PublicEvent[] {
  const q = fold(filters.q);
  const sport = fold(filters.sport);
  const city = fold(filters.city);
  return events.filter(
    (event) =>
      (!q || fold(event.name).includes(q)) &&
      (!sport || fold(event.sport) === sport) &&
      (!city || fold(event.venue).includes(city)) &&
      matchesDates(event, filters.from, filters.to) &&
      (filters.age === null || matchesAge(event, filters.age)) &&
      (!filters.availability || availabilityOf(event, now) === filters.availability),
  );
}

/**
 * Upcoming events first (soonest first), then past ones (most recent first), then events without a date.
 * Ties break on the name so the order never changes between two loads.
 */
export function sortEvents(events: readonly PublicEvent[], now: Date): PublicEvent[] {
  const rank = (event: PublicEvent): [number, number] => {
    const start = firstStart(event);
    const end = lastEnd(event);
    if (!start || !end) return [2, 0];
    if (end >= now) return [0, start.getTime()];
    return [1, -end.getTime()];
  };
  return [...events].sort((a, b) => {
    const [ga, ka] = rank(a);
    const [gb, kb] = rank(b);
    return ga - gb || ka - kb || a.name.localeCompare(b.name, "fr");
  });
}

export interface Page<T> {
  items: T[];
  page: number;
  pages: number;
  total: number;
}

/** A page beyond the end falls back to the last one, so a stale link never shows an empty list. */
export function paginate<T>(items: readonly T[], page: number, size = PAGE_SIZE): Page<T> {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(page, 1), pages);
  return { items: items.slice((current - 1) * size, current * size), page: current, pages, total: items.length };
}

/** Distinct sports (first spelling wins, case and accents ignored), alphabetical. */
export function listSports(events: readonly PublicEvent[]): string[] {
  const seen = new Map<string, string>();
  for (const event of events) {
    const key = fold(event.sport);
    if (key && !seen.has(key)) seen.set(key, event.sport.trim());
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, "fr"));
}
