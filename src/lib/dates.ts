/**
 * Dates are stored in UTC (timestamptz) and displayed in Africa/Libreville.
 * Never rely on the browser or server time zone: every conversion names the zone explicitly.
 */
export const APP_TIME_ZONE = "Africa/Libreville";

/** Calendar date without time zone, "YYYY-MM-DD". */
export type CalendarDate = string & { readonly __brand: "CalendarDate" };

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isCalendarDate(value: string): value is CalendarDate {
  const match = CALENDAR_DATE.exec(value);
  if (!match) return false;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
}

export function toCalendarDate(value: string): CalendarDate {
  if (!isCalendarDate(value)) throw new RangeError(`Invalid calendar date: ${value}`);
  return value;
}

export function splitCalendarDate(value: CalendarDate): { year: number; month: number; day: number } {
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  return { year, month, day };
}

function partsIn(instant: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(formatter.formatToParts(instant).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** Calendar day of an instant in Libreville. */
export function librevilleDay(instant: Date): CalendarDate {
  const p = partsIn(instant, APP_TIME_ZONE);
  return toCalendarDate(`${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`);
}

/** Offset (ms) of a zone at a given instant, computed from Intl (no hard-coded UTC+1). */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const p = partsIn(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * Converts a Libreville wall-clock time ("2026-12-05T09:00") to a UTC instant.
 * Used for event opening and closing times entered by organizers (RG-06).
 */
export function fromLibrevilleWallTime(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!match) throw new RangeError(`Invalid wall time: ${value}`);
  const [, y, mo, d, h, mi, s] = match;
  const naiveUtc = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? 0));
  const offset = zoneOffsetMs(new Date(naiveUtc), APP_TIME_ZONE);
  return new Date(naiveUtc - offset);
}

/**
 * Libreville wall-clock time of an instant, "YYYY-MM-DDTHH:mm": the value of an `<input type="datetime-local">`.
 * Inverse of `fromLibrevilleWallTime` (minutes precision).
 */
export function toLibrevilleWallTime(instant: Date | string): string {
  const p = partsIn(typeof instant === "string" ? new Date(instant) : instant, APP_TIME_ZONE);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${p.year}-${two(p.month)}-${two(p.day)}T${two(p.hour)}:${two(p.minute)}`;
}

/** True for a real, existing wall-clock time ("2026-02-30T10:00" is not). */
export function isWallTime(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;
  try {
    return toLibrevilleWallTime(fromLibrevilleWallTime(value)) === value;
  } catch {
    return false;
  }
}

const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: APP_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
});

const dateTimeFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: APP_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

const dateWithYearFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: APP_TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "samedi 5 décembre" (charte); the year is added when it is not the current one: "vendredi 7 mai 2027". */
export function formatDay(instant: Date, now: Date = new Date()): string {
  const sameYear = librevilleDay(instant).slice(0, 4) === librevilleDay(now).slice(0, 4);
  return (sameYear ? dateFormatter : dateWithYearFormatter).format(instant);
}

/** Day of the month and short month in Libreville: { day: "5", month: "déc." } (event ticket stub). */
export function dayAndMonth(instant: Date): { day: string; month: string } {
  const parts = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: APP_TIME_ZONE })
    .formatToParts(instant)
    .reduce<Record<string, string>>((acc, part) => ({ ...acc, [part.type]: part.value }), {});
  return { day: parts.day ?? "", month: parts.month ?? "" };
}

const timeFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: APP_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** "09:00" (Libreville). */
export function formatTime(instant: Date): string {
  return timeFormatter.format(instant).replace(/\u202f|\u00a0/g, " ");
}

/** "samedi 5 décembre à 09:00". */
export function formatDayTime(instant: Date): string {
  return dateTimeFormatter.format(instant);
}

const calendarFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "1 mai 2015" for a calendar date (birth date): no time zone shift possible. */
export function formatCalendarDate(value: CalendarDate): string {
  const { year, month, day } = splitCalendarDate(value);
  return calendarFormatter.format(new Date(Date.UTC(year, month - 1, day)));
}

/** Whole calendar days from `from` to `to`, both read as Libreville days (0 = same day, negative = past). */
export function daysUntil(to: Date, from: Date): number {
  const a = splitCalendarDate(librevilleDay(from));
  const b = splitCalendarDate(librevilleDay(to));
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86_400_000);
}
