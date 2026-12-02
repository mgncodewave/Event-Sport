import { splitCalendarDate, type CalendarDate } from "@/lib/dates";

/**
 * Age rules (RG-01, RG-02, D-005, D-006). Pure functions; the SQL twin `private.age_at()` must give
 * identical results (shared test cases in `age.cases.ts`).
 *
 * - `completed_years`: age révolu. A person born on 29 February reaches their birthday on 1 March
 *   in non-leap years.
 * - `birth_year`: reference year minus birth year (football-style "année de naissance").
 */
export type AgeCalculation = "completed_years" | "birth_year";
export type AgeReferenceMode = "first_match" | "jan_1";

export const MAJORITY_AGE = 18;

export function ageAt(birthDate: CalendarDate, referenceDate: CalendarDate, calculation: AgeCalculation): number {
  const birth = splitCalendarDate(birthDate);
  const ref = splitCalendarDate(referenceDate);
  if (referenceDate < birthDate) {
    throw new RangeError("Reference date is before birth date");
  }
  if (calculation === "birth_year") return ref.year - birth.year;
  const birthdayReached = ref.month > birth.month || (ref.month === birth.month && ref.day >= birth.day);
  return ref.year - birth.year - (birthdayReached ? 0 : 1);
}

/** Reference date of an event: first match day, or 1 January of that year. */
export function referenceDate(mode: AgeReferenceMode, firstMatchDay: CalendarDate): CalendarDate {
  if (mode === "first_match") return firstMatchDay;
  return `${splitCalendarDate(firstMatchDay).year}-01-01` as CalendarDate;
}

/**
 * Minority (RG-02, D-006): always completed years at the registration date,
 * regardless of the event's age settings (legal protection takes precedence).
 */
export function isMinor(birthDate: CalendarDate, registrationDay: CalendarDate): boolean {
  return ageAt(birthDate, registrationDay, "completed_years") < MAJORITY_AGE;
}

export interface AgeBand {
  id: string;
  ageMin: number;
  ageMax: number | null;
}

/** Categories whose bounds contain the age (inclusive). Several may match; none is a valid outcome. */
export function matchingBands<T extends AgeBand>(age: number, bands: readonly T[]): T[] {
  return bands.filter((b) => age >= b.ageMin && (b.ageMax === null || age <= b.ageMax));
}
