import type { CalendarDate } from "@/lib/dates";
import type { CategoryBand, EventAgeRules } from "./categories";

/**
 * Shared category cases. The same rows are asserted in `supabase/tests/0008_events.test.sql`
 * (`compute_category`), so TypeScript and SQL never diverge. Update both when adding a case.
 */
export const categoryBands: readonly CategoryBand[] = [
  { id: "u13", label: "U13 à U15", ageMin: 12, ageMax: 14, sex: "any", position: 0 },
  { id: "u16", label: "U16 à U18", ageMin: 15, ageMax: 17, sex: "any", position: 1 },
  { id: "sen", label: "Seniors", ageMin: 23, ageMax: null, sex: "any", position: 2 },
  { id: "dam", label: "Dames Open", ageMin: 15, ageMax: null, sex: "female", position: 3 },
];

/** Saturday 5 December 2026, 08:00 in Libreville (07:00 UTC). */
const saturday = new Date("2026-12-05T07:00:00Z");

const base: EventAgeRules = {
  ageReferenceMode: "first_match",
  ageCalculation: "completed_years",
  firstSessionStart: saturday,
};

export interface CategoryCase {
  label: string;
  birth: CalendarDate;
  sex: "female" | "male" | null;
  rules: EventAgeRules;
  /** Matching labels in the order of the SQL function. Empty when nothing matches, born after the reference date included. */
  expected: string[];
}

const d = (value: string) => value as CalendarDate;

export const categoryCases: readonly CategoryCase[] = [
  {
    label: "14 ans, premier match le 2026-12-05",
    birth: d("2012-06-15"),
    sex: "male",
    rules: base,
    expected: ["U13 à U15"],
  },
  {
    label: "la veille des 18 ans reste U16 à U18",
    birth: d("2008-12-06"),
    sex: "male",
    rules: base,
    expected: ["U16 à U18"],
  },
  {
    label: "plusieurs catégories peuvent correspondre",
    birth: d("2008-12-06"),
    sex: "female",
    rules: base,
    expected: ["U16 à U18", "Dames Open"],
  },
  {
    label: "18 ans : aucune catégorie est un résultat valide",
    birth: d("2008-12-05"),
    sex: "male",
    rules: base,
    expected: [],
  },
  {
    label: "catégorie réservée aux femmes",
    birth: d("2008-12-05"),
    sex: "female",
    rules: base,
    expected: ["Dames Open"],
  },
  { label: "tranche d’âge sans maximum", birth: d("2002-01-01"), sex: "male", rules: base, expected: ["Seniors"] },
  {
    label: "sexe inconnu : catégories mixtes seulement",
    birth: d("2008-12-06"),
    sex: null,
    rules: base,
    expected: ["U16 à U18"],
  },
  { label: "né après la date de référence", birth: d("2027-01-01"), sex: "male", rules: base, expected: [] },
  {
    label: "référence au 1er janvier, années révolues (17 ans)",
    birth: d("2008-12-31"),
    sex: "male",
    rules: { ...base, ageReferenceMode: "jan_1" },
    expected: ["U16 à U18"],
  },
  {
    label: "référence au 1er janvier, année de naissance (18 ans)",
    birth: d("2008-12-31"),
    sex: "male",
    rules: { ...base, ageReferenceMode: "jan_1", ageCalculation: "birth_year" },
    expected: [],
  },
  {
    label: "une session à 23:30 UTC est déjà le lendemain à Libreville (18 ans)",
    birth: d("2008-12-06"),
    sex: "male",
    rules: { ...base, firstSessionStart: new Date("2026-12-05T23:30:00Z") },
    expected: [],
  },
];
