import { ageAt, type AgeCalculation } from "@/lib/age";
import { isCalendarDate } from "@/lib/dates";
import type { DocumentType } from "./constants";

/*
 * What a verifier looks at, per paper (doc 09 §6). Aids for the person; the database does not enforce them, it only
 * enforces who may decide and that a refusal has a reason.
 */
export type Check = "name" | "birth" | "readable";

export const CHECKS_BY_TYPE: Record<DocumentType, readonly Check[]> = {
  identity: ["name", "birth", "readable"],
  parental_authorization: ["name", "readable"],
  medical_certificate: ["name", "readable"],
  photo: ["readable"],
};

/** The checks of one paper are all ticked. */
export function checklistDone(type: DocumentType, ticked: ReadonlySet<Check>): boolean {
  return CHECKS_BY_TYPE[type].every((check) => ticked.has(check));
}

export type DateComparison =
  | { kind: "empty" }
  | { kind: "invalid" }
  | { kind: "match" }
  | { kind: "mismatch"; ageAtReference: number | null; outOfCategory: boolean };

/**
 * The birth date a verifier read on the paper against the one on the file, and against the category. The age is
 * worked out with the event's own rule (reference day and way of counting), the same as the registration did.
 */
export function compareReadDate(input: {
  read: string;
  declared: string;
  referenceDate: string;
  calculation: AgeCalculation;
  category: { ageMin: number; ageMax: number | null };
}): DateComparison {
  const read = input.read.trim();
  if (read === "") return { kind: "empty" };
  if (!isCalendarDate(read) || !isCalendarDate(input.referenceDate) || read > input.referenceDate) {
    return { kind: "invalid" };
  }
  if (read === input.declared) return { kind: "match" };
  const age = ageAt(read, input.referenceDate, input.calculation);
  const outOfCategory = age < input.category.ageMin || (input.category.ageMax !== null && age > input.category.ageMax);
  return { kind: "mismatch", ageAtReference: age, outOfCategory };
}

/** Whole minutes between a deposit and now, never negative. */
export function waitingMinutes(since: string | null, now: Date): number {
  if (!since) return 0;
  return Math.max(0, Math.floor((now.getTime() - new Date(since).getTime()) / 60_000));
}

export const QUEUE_FILTERS = ["all", "minors", "refused"] as const;
export type QueueFilter = (typeof QUEUE_FILTERS)[number];

/** What the address carries (`?filtre=mineurs`), in the language of the people who read it. */
export const FILTER_PARAM: Record<QueueFilter, string | null> = { all: null, minors: "mineurs", refused: "refuses" };

export function parseQueueFilter(value: string | string[] | undefined): QueueFilter {
  const first = Array.isArray(value) ? value[0] : value;
  const found = QUEUE_FILTERS.find((filter) => FILTER_PARAM[filter] === first);
  return found ?? "all";
}

/** The files a filter keeps. */
export function applyQueueFilter<T extends { isMinor: boolean; refusals: number }>(
  rows: T[],
  filter: QueueFilter,
): T[] {
  if (filter === "minors") return rows.filter((row) => row.isMinor);
  if (filter === "refused") return rows.filter((row) => row.refusals > 0);
  return rows;
}
