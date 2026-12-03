import type { Database } from "@/lib/supabase/database.types";
import type { RegistrationStatus } from "./status";

type Row = Database["public"]["Functions"]["my_registrations"]["Returns"][number];

/** A registration as the participant reads it (what `my_registrations()` returns, in camelCase). */
export interface RegistrationFile {
  id: string;
  status: RegistrationStatus;
  /** Status once an elapsed hold is read as expired. */
  effectiveStatus: RegistrationStatus;
  reservedUntil: string | null;
  amountFcfa: number;
  ageAtReference: number;
  event: {
    id: string;
    name: string;
    slug: string;
    sport: string;
    venue: string;
    status: string;
    firstSessionAt: string | null;
  };
  category: { id: string; label: string };
  participant: { id: string; firstName: string; lastName: string; isMinor: boolean };
  rulesAcceptedAt: string | null;
  consentParticipationAt: string | null;
  consentImageAt: string | null;
  consentHealthAt: string | null;
  hasHealthInfo: boolean;
  duplicateSuspected: boolean;
  createdAt: string;
  updatedAt: string;
}

export function toFile(row: Row): RegistrationFile {
  return {
    id: row.id,
    status: row.status,
    effectiveStatus: row.effective_status,
    reservedUntil: row.reserved_until,
    amountFcfa: row.amount_fcfa,
    ageAtReference: row.age_at_reference,
    event: {
      id: row.event_id,
      name: row.event_name,
      slug: row.event_slug,
      sport: row.event_sport,
      venue: row.event_venue,
      status: row.event_status,
      firstSessionAt: row.first_session_at,
    },
    category: { id: row.category_id, label: row.category_label },
    participant: {
      id: row.participant_id,
      firstName: row.participant_first_name,
      lastName: row.participant_last_name,
      isMinor: row.participant_is_minor,
    },
    rulesAcceptedAt: row.rules_accepted_at,
    consentParticipationAt: row.consent_participation_at,
    consentImageAt: row.consent_image_at,
    consentHealthAt: row.consent_health_at,
    hasHealthInfo: row.has_health_info,
    duplicateSuspected: row.duplicate_suspected,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** One participant of the account with the categories open to them for an event (computed by the database). */
export interface StartOption {
  participantId: string;
  firstName: string;
  lastName: string;
  isMinor: boolean;
  isSelf: boolean;
  age: number | null;
  categories: { id: string; label: string; priceFcfa: number; remaining: number; isOpen: boolean }[];
  /**
   * An active file of this participant for the event: resumed, never duplicated (RG-03). While nothing is held
   * (draft or expired) its category can still be changed from the start screen.
   */
  existing: { id: string; status: RegistrationStatus; categoryId: string } | null;
}
