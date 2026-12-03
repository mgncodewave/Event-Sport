import type { CategorySex, DocumentRequirement, DocumentType, RefundRule } from "./status";

/** Values held by the S20 form (strings are what inputs hold). `key` is a client-only row identity. */
export interface SessionValues {
  key: string;
  id?: string;
  name: string;
  startsAt: string;
  endsAt: string;
}

export interface InfoValues {
  name: string;
  slug: string;
  sport: string;
  description: string;
  venue: string;
  venueMapUrl: string;
  registrationOpensAt: string;
  registrationClosesAt: string;
  /** Hours a seat is held for a payment at the desk (1 to 336). */
  cashHoldHours: string;
  sessions: SessionValues[];
}

export interface CategoryValues {
  key: string;
  id?: string;
  label: string;
  ageMin: string;
  ageMax: string;
  sex: CategorySex;
  level: string;
  quota: string;
  price: string;
  deadline: string;
  documents: Record<DocumentType, DocumentRequirement>;
}

export interface CategoriesValues {
  ageReferenceMode: "first_match" | "jan_1";
  ageCalculation: "completed_years" | "birth_year";
  refundCutoffDays: string;
  refundBeforeCutoff: RefundRule;
  refundAfterCutoff: RefundRule;
  refundMedicalException: boolean;
  categories: CategoryValues[];
}

export interface RulesValues {
  body: string;
}

export type ActionFailureCode =
  | "validation"
  | "forbidden"
  | "auth"
  | "reauth"
  | "not_found"
  | "cancelled"
  | "invalid_transition"
  | "blocked"
  | "error";

/** Result of every S20 server action: never throws for expected failures. */
export type ActionResult<T = null> =
  | { ok: true; data: T; savedAt: string }
  | { ok: false; code: ActionFailureCode; message: string; fields?: Record<string, string>; blockers?: string[] };
