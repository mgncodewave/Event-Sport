import type { Database } from "@/lib/supabase/database.types";
import type { PaymentState } from "./types";

/**
 * Pure rules of the cash desk and of the Finance screens: what to show, in which order, with which words. Everything
 * that decides (amounts, states, who may) lives in the database; this only chooses what is put in front of people.
 */

export const FINANCE_VIEWS = ["paiements", "a-verifier", "remboursements", "caisses", "reglages"] as const;
export type FinanceView = (typeof FINANCE_VIEWS)[number];

/** The views the event's manager can open too: row security gives them no payment, only the cash and the limits. */
export const SHARED_VIEWS: readonly FinanceView[] = ["caisses", "reglages"];

/** A platform admin may read the payments (row security, `is_finance_of_event`) but never act on them: no Finance queues. */
export const ADMIN_VIEWS: readonly FinanceView[] = ["paiements", ...SHARED_VIEWS];

/** The view named by `?vue=`, or the first allowed one; an unknown or forbidden value is never an error page. */
export function parseFinanceView(value: string | string[] | undefined, allowed: readonly FinanceView[]): FinanceView {
  const raw = Array.isArray(value) ? value[0] : value;
  const found = FINANCE_VIEWS.find((view) => view === raw);
  if (found && allowed.includes(found)) return found;
  return allowed[0] ?? "caisses";
}

/** The short code printed on a reservation: the last 8 characters of the file's identifier (same rule as the database). */
export function deskCode(registrationId: string): string {
  return registrationId.replaceAll("-", "").slice(24, 32).toUpperCase();
}

/** Defaults of the organization's limits, as applied by the database when nothing was set. */
export const DEFAULT_LIMITS = { doubleValidationFcfa: 25_000, dailyCapFcfa: 200_000, cashGapAlertFcfa: 1_000 } as const;

type PaymentMode = Database["public"]["Enums"]["payment_mode"];

export interface PaymentLike {
  mode: PaymentMode;
  status: PaymentState;
  expires_at: string | null;
  amount_fcfa: number;
  received_amount_fcfa: number | null;
}

export type VerifyReason = "mismatch" | "expired" | "pending";

/**
 * Why a Mobile Money payment needs a human: the operator announced another amount, or nothing came back in time.
 * A payment that failed or that was never asked is not shown here (nothing is owed either way).
 */
export function verifyReason(payment: PaymentLike, now: Date): VerifyReason | null {
  if (payment.mode !== "mobile_money") return null;
  if (payment.status === "mismatch") return "mismatch";
  if (payment.status === "expired") return "expired";
  if (payment.status === "pending" && payment.expires_at && new Date(payment.expires_at).getTime() <= now.getTime()) {
    return "pending";
  }
  return null;
}

export interface RefundLike {
  status: "requested" | "awaiting_second" | "approved" | "rejected" | "refunded";
  amount_fcfa: number;
  requested_by: string | null;
  first_approver: string | null;
}

export type RefundAction = "approve" | "reject" | "markPaid";

/**
 * The buttons offered for one refund to one account. The database refuses what is not allowed; this only avoids
 * offering a button that cannot work (nobody approves their own request, nobody gives the second validation twice).
 */
export function refundActions(refund: RefundLike, userId: string): RefundAction[] {
  if (refund.status === "approved") return ["markPaid"];
  if (refund.status === "requested") return refund.requested_by === userId ? ["reject"] : ["approve", "reject"];
  if (refund.status === "awaiting_second") {
    const blocked = refund.requested_by === userId || refund.first_approver === userId;
    return blocked ? ["reject"] : ["approve", "reject"];
  }
  return [];
}

/** True when the amount needs two different approvers. */
export function needsDoubleValidation(amountFcfa: number, thresholdFcfa: number): boolean {
  return amountFcfa > thresholdFcfa;
}

/** A closing gap is flagged from the organization's threshold (at least 1 FCFA). */
export function isGapAlert(gapFcfa: number, alertFcfa: number): boolean {
  return Math.abs(gapFcfa) >= Math.max(alertFcfa, 1);
}

/** What the screens total: only what is really in (a confirmed payment), split by mode. */
export function totalsOf(payments: readonly (PaymentLike & { applied?: boolean })[]) {
  let confirmed = 0;
  let mobile = 0;
  let cash = 0;
  for (const payment of payments) {
    if (payment.status !== "confirmed" || payment.mode === "free") continue;
    const amount = payment.received_amount_fcfa ?? payment.amount_fcfa;
    confirmed += amount;
    if (payment.mode === "mobile_money" || payment.mode === "manual") mobile += amount;
    else cash += amount;
  }
  return { confirmed, mobile, cash };
}

/** The settings form: whole positive amounts, the daily cap never below the double-validation threshold. */
export function validSettings(values: { doubleValidation: number; dailyCap: number; gapAlert: number }): boolean {
  const { doubleValidation, dailyCap, gapAlert } = values;
  // Same bounds as the table's checks (10 million for a threshold, 100 million for the daily cap).
  const whole = (n: number, max: number) => Number.isInteger(n) && n > 0 && n <= max;
  return (
    whole(doubleValidation, 10_000_000) &&
    whole(gapAlert, 10_000_000) &&
    whole(dailyCap, 100_000_000) &&
    dailyCap >= doubleValidation
  );
}
