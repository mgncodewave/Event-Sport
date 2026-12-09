import type { CategorySex, DocumentRequirement, DocumentType, RefundRule } from "@/features/events/status";

/**
 * What the public site knows about an event. Plain JSON on purpose (ISO strings, numbers): it travels through the
 * Next.js cache and into server components. Built from rows the public may read (RLS: published events only).
 */
export interface PublicSession {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
}

export interface PublicCategory {
  id: string;
  label: string;
  ageMin: number;
  ageMax: number | null;
  sex: CategorySex;
  level: string | null;
  quota: number;
  /** Seats already taken and seats left, computed by the database (`category_places`). */
  taken: number;
  remaining: number;
  priceFcfa: number;
  registrationDeadline: string | null;
}

export interface PublicEvent {
  id: string;
  slug: string;
  name: string;
  sport: string;
  description: string;
  venue: string;
  venueMapUrl: string | null;
  coverImagePath: string | null;
  registrationOpensAt: string | null;
  registrationClosesAt: string | null;
  registrationOverrideUntil: string | null;
  ageReferenceMode: "first_match" | "jan_1";
  refund: {
    cutoffDays: number;
    beforeCutoff: RefundRule;
    afterCutoff: RefundRule;
    medicalException: boolean;
  };
  sessions: PublicSession[];
  categories: PublicCategory[];
}

/** Heavier parts, loaded for the event page only. */
export interface PublicEventDetail {
  documents: { categoryId: string; type: DocumentType; appliesTo: Exclude<DocumentRequirement, "none"> }[];
  rules: { version: number; body: string } | null;
}

/** Counters of the home page, counted by the database. */
export interface PublicStats {
  eventsPublished: number;
  eventsOpen: number;
  sports: number;
  participants: number;
}

/** Derived state shown on cards and filters. Never stored. */
export type Availability = "open" | "full" | "soon" | "closed";
export const availabilities = ["open", "full", "soon", "closed"] as const satisfies readonly Availability[];
