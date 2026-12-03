import type { Database } from "@/lib/supabase/database.types";

export type RegistrationStatus = Database["public"]["Enums"]["registration_status"];

/** An online hold lasts 15 minutes (RG-04). The desk hold is a setting of the event (`events.cash_hold_hours`). */
export const ONLINE_HOLD_MINUTES = 15;

/**
 * Every move a registration may make (doc 01 §6). TypeScript twin of `private.registration_transition_allowed()`:
 * a test reads the migration and fails when the two lists differ. The database is the one that enforces it.
 */
export const TRANSITIONS: Readonly<Record<RegistrationStatus, readonly RegistrationStatus[]>> = {
  draft: ["pending_payment", "reserved_cash", "abandoned"],
  pending_payment: ["paid", "expired"],
  reserved_cash: ["paid", "expired"],
  expired: ["pending_payment", "reserved_cash"],
  paid: ["documents_review", "validated", "refunded"],
  documents_review: ["validated", "rejected"],
  rejected: ["documents_review"],
  validated: ["present", "cancelled"],
  present: [],
  abandoned: [],
  cancelled: ["refunded"],
  refunded: [],
};

export const canTransition = (from: RegistrationStatus, to: RegistrationStatus): boolean =>
  TRANSITIONS[from].includes(to);

const WAITING: readonly RegistrationStatus[] = ["pending_payment", "reserved_cash"];

/** A hold that ran out reads as expired without waiting for any job (RG-04). */
export function effectiveStatus(
  status: RegistrationStatus,
  reservedUntil: string | null,
  now: Date,
): RegistrationStatus {
  if (WAITING.includes(status) && reservedUntil && new Date(reservedUntil).getTime() <= now.getTime()) return "expired";
  return status;
}

/** Whole seconds left on a hold, never negative. */
export function secondsLeft(reservedUntil: string | null, now: Date): number {
  if (!reservedUntil) return 0;
  return Math.max(0, Math.ceil((new Date(reservedUntil).getTime() - now.getTime()) / 1000));
}

/** A seat is taken by a paid file (documents in review or refused included) and by a live hold (RG-04). */
export function holdsSeat(status: RegistrationStatus, reservedUntil: string | null, now: Date): boolean {
  if (["paid", "documents_review", "rejected", "validated", "present"].includes(status)) return true;
  return effectiveStatus(status, reservedUntil, now) !== "expired" && WAITING.includes(status);
}

/** Files that can still change and deserve the first place in "Mes inscriptions". */
export function isActive(status: RegistrationStatus): boolean {
  return !["abandoned", "cancelled", "refunded"].includes(status);
}

/** The participant can fill in the form (and take a hold) from these two states only. */
export const isEditable = (status: RegistrationStatus): boolean => status === "draft" || status === "expired";

/** Short reference to read out at the desk. Derived from the id: it identifies, it grants nothing. */
export const referenceOf = (id: string): string => `INS-${id.replaceAll("-", "").slice(0, 8).toUpperCase()}`;

/** "mm:ss" for a countdown, "h:mm:ss" past an hour. */
export function formatCountdown(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}
