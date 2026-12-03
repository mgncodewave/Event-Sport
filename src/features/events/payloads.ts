import { fromLibrevilleWallTime, toLibrevilleWallTime } from "@/lib/dates";
import { defaultDocuments } from "./defaults";
import type { CategoriesParsed, InfoParsed } from "./schemas";
import { documentTypes, type DocumentRequirement, type DocumentType } from "./status";
import type { CategoriesValues, CategoryValues, InfoValues, RulesValues, SessionValues } from "./types";

/** Wall time -> UTC instant (ISO), or null for an empty value. */
export const toInstant = (wallTime: string | null): string | null =>
  wallTime ? fromLibrevilleWallTime(wallTime).toISOString() : null;

/** JSON sent to `replace_event_sessions()`. Rows keep their order (it becomes `position`). */
export function sessionsPayload(sessions: InfoParsed["sessions"]) {
  return sessions.map((session) => ({
    id: session.id ?? null,
    name: session.name,
    starts_at: toInstant(session.startsAt),
    ends_at: toInstant(session.endsAt),
  }));
}

/** JSON sent to `replace_event_categories()`: categories with their required documents. */
export function categoriesPayload(categories: CategoriesParsed["categories"]) {
  return categories.map((category) => ({
    id: category.id ?? null,
    label: category.label,
    age_min: category.ageMin,
    age_max: category.ageMax,
    sex: category.sex,
    level: category.level || null,
    quota: category.quota,
    price_fcfa: category.price,
    registration_deadline: toInstant(category.deadline),
    team_price_fcfa: null,
    documents: documentTypes.flatMap((type) =>
      category.documents[type] === "none" ? [] : [{ type, applies_to: category.documents[type] }],
    ),
  }));
}

export const newKey = () => globalThis.crypto.randomUUID();

export const emptySession = (): SessionValues => ({ key: newKey(), name: "", startsAt: "", endsAt: "" });

export function emptyCategory(partial: Partial<CategoryValues> = {}): CategoryValues {
  return {
    key: newKey(),
    label: "",
    ageMin: "",
    ageMax: "",
    sex: "any",
    level: "",
    quota: "",
    price: "",
    deadline: "",
    documents: { ...defaultDocuments },
    ...partial,
  };
}

// ---- Database rows -> form values ------------------------------------------------------------------------------

export interface EventRow {
  name: string;
  slug: string;
  sport: string;
  description: string;
  venue: string;
  venue_map_url: string | null;
  registration_opens_at: string | null;
  registration_closes_at: string | null;
  cash_hold_hours: number;
  age_reference_mode: "first_match" | "jan_1";
  age_calculation: "completed_years" | "birth_year";
  refund_cutoff_days: number;
  refund_before_cutoff: CategoriesValues["refundBeforeCutoff"];
  refund_after_cutoff: CategoriesValues["refundAfterCutoff"];
  refund_medical_exception: boolean;
}

export interface SessionRow {
  id: string;
  name: string;
  starts_at: string;
  ends_at: string;
}

export interface CategoryRow {
  id: string;
  label: string;
  age_min: number;
  age_max: number | null;
  sex: CategoryValues["sex"];
  level: string | null;
  quota: number;
  price_fcfa: number;
  registration_deadline: string | null;
}

export interface DocumentRow {
  category_id: string;
  type: DocumentType;
  applies_to: Exclude<DocumentRequirement, "none">;
}

export function toInfoValues(event: EventRow, sessions: SessionRow[]): InfoValues {
  return {
    name: event.name,
    slug: event.slug,
    sport: event.sport,
    description: event.description,
    venue: event.venue,
    venueMapUrl: event.venue_map_url ?? "",
    registrationOpensAt: event.registration_opens_at ? toLibrevilleWallTime(event.registration_opens_at) : "",
    registrationClosesAt: event.registration_closes_at ? toLibrevilleWallTime(event.registration_closes_at) : "",
    cashHoldHours: String(event.cash_hold_hours),
    sessions: sessions.map((s) => ({
      key: s.id,
      id: s.id,
      name: s.name,
      startsAt: toLibrevilleWallTime(s.starts_at),
      endsAt: toLibrevilleWallTime(s.ends_at),
    })),
  };
}

export function toCategoriesValues(
  event: EventRow,
  categories: CategoryRow[],
  documents: DocumentRow[],
): CategoriesValues {
  return {
    ageReferenceMode: event.age_reference_mode,
    ageCalculation: event.age_calculation,
    refundCutoffDays: String(event.refund_cutoff_days),
    refundBeforeCutoff: event.refund_before_cutoff,
    refundAfterCutoff: event.refund_after_cutoff,
    refundMedicalException: event.refund_medical_exception,
    categories: categories.map((c) => ({
      key: c.id,
      id: c.id,
      label: c.label,
      ageMin: String(c.age_min),
      ageMax: c.age_max === null ? "" : String(c.age_max),
      sex: c.sex,
      level: c.level ?? "",
      quota: String(c.quota),
      price: String(c.price_fcfa),
      deadline: c.registration_deadline ? toLibrevilleWallTime(c.registration_deadline) : "",
      documents: Object.fromEntries(
        documentTypes.map((type) => [
          type,
          documents.find((d) => d.category_id === c.id && d.type === type)?.applies_to ?? "none",
        ]),
      ) as Record<DocumentType, DocumentRequirement>,
    })),
  };
}

export const toRulesValues = (body: string | null): RulesValues => ({ body: body ?? "" });
