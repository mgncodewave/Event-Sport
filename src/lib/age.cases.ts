import type { AgeCalculation } from "@/lib/age";

/**
 * Shared age cases. The same rows are asserted in `supabase/tests/0002_age.test.sql`
 * so that TypeScript and SQL never diverge. Update both when adding a case.
 */
export interface AgeCase {
  label: string;
  birth: string;
  reference: string;
  calculation: AgeCalculation;
  expected: number;
}

export const ageCases: readonly AgeCase[] = [
  {
    label: "veille des 18 ans (17 ans 364 jours)",
    birth: "2008-12-06",
    reference: "2026-12-05",
    calculation: "completed_years",
    expected: 17,
  },
  {
    label: "jour des 18 ans",
    birth: "2008-12-05",
    reference: "2026-12-05",
    calculation: "completed_years",
    expected: 18,
  },
  {
    label: "année de naissance, avant l'anniversaire",
    birth: "2008-12-06",
    reference: "2026-12-05",
    calculation: "birth_year",
    expected: 18,
  },
  {
    label: "année de naissance, 1er janvier",
    birth: "2008-12-31",
    reference: "2026-01-01",
    calculation: "birth_year",
    expected: 18,
  },
  {
    label: "âge révolu au 1er janvier",
    birth: "2008-12-31",
    reference: "2026-01-01",
    calculation: "completed_years",
    expected: 17,
  },
  {
    label: "né un 29 février, 28 février d'une année non bissextile",
    birth: "2008-02-29",
    reference: "2026-02-28",
    calculation: "completed_years",
    expected: 17,
  },
  {
    label: "né un 29 février, 1er mars d'une année non bissextile",
    birth: "2008-02-29",
    reference: "2026-03-01",
    calculation: "completed_years",
    expected: 18,
  },
  {
    label: "né un 29 février, 29 février d'une année bissextile",
    birth: "2012-02-29",
    reference: "2028-02-29",
    calculation: "completed_years",
    expected: 16,
  },
  {
    label: "jour de naissance",
    birth: "2020-06-15",
    reference: "2020-06-15",
    calculation: "completed_years",
    expected: 0,
  },
];
