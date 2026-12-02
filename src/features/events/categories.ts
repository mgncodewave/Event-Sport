import {
  ageAt,
  matchingBands,
  referenceDate,
  type AgeBand,
  type AgeCalculation,
  type AgeReferenceMode,
} from "@/lib/age";
import { librevilleDay } from "@/lib/dates";
import type { CalendarDate } from "@/lib/dates";
import type { CategorySex } from "./status";

export interface CategoryBand extends AgeBand {
  label: string;
  sex: CategorySex;
  position: number;
}

export interface EventAgeRules {
  ageReferenceMode: AgeReferenceMode;
  ageCalculation: AgeCalculation;
  /** Start of the earliest session (an instant): the reference day is read in Libreville. */
  firstSessionStart: Date | null;
}

export interface CategoryMatch<T extends CategoryBand> {
  age: number;
  categories: T[];
}

/**
 * Category of a participant (RG-01). TypeScript twin of `public.compute_category()`, tested on the same
 * cases (`category.cases.ts`). Several categories may match; none is a valid outcome. A person whose sex is
 * unknown only matches mixed ("any") categories. Born after the reference date: no category.
 */
export function categoriesFor<T extends CategoryBand>(
  rules: EventAgeRules,
  birthDate: CalendarDate,
  sex: "female" | "male" | null,
  categories: readonly T[],
): CategoryMatch<T> | null {
  if (!rules.firstSessionStart) throw new RangeError("event_without_session");
  const reference = referenceDate(rules.ageReferenceMode, librevilleDay(rules.firstSessionStart));
  if (birthDate > reference) return null;
  const age = ageAt(birthDate, reference, rules.ageCalculation);
  const matching = matchingBands(age, categories)
    .filter((c) => c.sex === "any" || c.sex === sex)
    .sort(
      (a, b) => b.ageMin - a.ageMin || a.position - b.position || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0),
    );
  return { age, categories: matching };
}

/** "12 à 14 ans", "23 ans et plus", "8 ans" (single age). */
export function formatAgeRange(ageMin: number, ageMax: number | null): string {
  if (ageMax === null) return `${ageMin} ans et plus`;
  if (ageMax === ageMin) return `${ageMin} ans`;
  return `${ageMin} à ${ageMax} ans`;
}
