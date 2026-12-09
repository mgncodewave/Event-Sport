/** Shared vocabulary of the events module (mirrors the database enums and function results). */
export const eventStatuses = ["draft", "public", "private", "closed", "cancelled"] as const;
export type EventStatus = (typeof eventStatuses)[number];

export const documentTypes = ["identity", "parental_authorization", "medical_certificate", "photo"] as const;
export type DocumentType = (typeof documentTypes)[number];
export type DocumentRequirement = "none" | "all" | "minors";

export const categorySexes = ["any", "female", "male"] as const;
export type CategorySex = (typeof categorySexes)[number];

export const refundRules = ["full", "minus_operator_fees", "none"] as const;
export type RefundRule = (typeof refundRules)[number];

/** Result of `event_registration_state()`. */
export type RegistrationState = "open" | "not_open" | "closed" | "cancelled" | "unavailable";

/** Result of `event_publish_blockers()`. */
export const publishBlockers = [
  "no_session",
  "no_venue",
  "no_category",
  "no_rules",
  "rules_placeholders",
  "registration_closes_after_event",
] as const;
export type PublishBlocker = (typeof publishBlockers)[number];

export function isPublishBlocker(value: string): value is PublishBlocker {
  return (publishBlockers as readonly string[]).includes(value);
}

/** Wizard step (1 information, 2 categories and prices, 3 documents and rules) that fixes each blocker. */
export const blockerStep: Record<PublishBlocker, 1 | 2 | 3> = {
  no_session: 1,
  no_venue: 1,
  registration_closes_after_event: 1,
  no_category: 2,
  no_rules: 3,
  rules_placeholders: 3,
};

export interface RegistrationWindow {
  status: EventStatus;
  registrationOpensAt: Date | null;
  registrationClosesAt: Date | null;
  registrationOverrideUntil: Date | null;
  firstSessionStart: Date | null;
}

/**
 * Registration window by date comparison (RG-06): no scheduled job. TypeScript twin of
 * `public.event_registration_state()`; the waiver only postpones the closing.
 */
export function registrationState(event: RegistrationWindow, now: Date): RegistrationState {
  if (event.status === "draft") return "unavailable";
  if (event.status === "cancelled") return "cancelled";
  if (event.status === "closed") return "closed";
  if (event.registrationOpensAt && now < event.registrationOpensAt) return "not_open";
  const base = event.registrationClosesAt ?? event.firstSessionStart;
  const times = [base, event.registrationOverrideUntil].filter((d): d is Date => d !== null);
  const closing = times.length > 0 ? new Date(Math.max(...times.map((d) => d.getTime()))) : null;
  if (closing && now >= closing) return "closed";
  return "open";
}
