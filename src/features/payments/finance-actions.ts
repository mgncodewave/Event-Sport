"use server";

import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { formatFcfa } from "@/lib/money";
import { requireRecentAuthentication, requireRole, type AuthContext } from "@/server/auth/guards";
import { sec_payments } from "@/messages/sections/payments";
import { validSettings } from "./finance-rules";
import {
  closeCashSchema,
  markRefundedSchema,
  refundIdSchema,
  rejectRefundSchema,
  requestRefundSchema,
  settingsSchema,
  settleSchema,
  type FinanceResult,
} from "./finance-schemas";

const messages = { payments: sec_payments } as const;

const t = messages.payments.finance;
type PgError = { code?: string; message?: string };
type Auth = { context: AuthContext } | { failure: FinanceResult & { ok: false } };

const fail = (message: string, extra: { reauth?: boolean } = {}): FinanceResult & { ok: false } => ({
  ok: false,
  message,
  ...extra,
});

/**
 * Who may act: the roles below for THIS event, and (for money decisions) a login less than 5 minutes old. The database
 * decides again, from the object's own event, so a forged event identifier here changes nothing.
 */
async function authorize(
  eventId: string,
  roles: readonly ("finance" | "event_manager")[],
  options: { critical: boolean },
): Promise<Auth> {
  try {
    const context = await requireRole(roles, { eventId });
    if (options.critical) requireRecentAuthentication(context);
    return { context };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    if (error.code === "REAUTHENTIFICATION_REQUISE") return { failure: fail(t.errors.reauth, { reauth: true }) };
    if (error.code === "INTERDIT") return { failure: fail(t.errors.forbidden) };
    return { failure: fail(t.errors.session) };
  }
}

function sentence(error: PgError): FinanceResult & { ok: false } {
  if (error.code === "42501" || error.message === "forbidden") return fail(t.errors.forbidden);
  if (error.message === "not_authenticated") return fail(t.errors.session);
  if (error.code === "P0002" || error.message === "not_found") return fail(t.errors.notFound);
  if (error.code === "22023") return fail(t.errors.invalid);
  log.error("finance_action_failed", { reason: error.code ?? "unknown" });
  return fail(t.errors.generic);
}

/**
 * Only for actions that answer outside a modal. An action answered inside a modal (FormDialog) must NOT revalidate:
 * the page would re-render at once, the row holding the modal would disappear with its answer, and the person would
 * never read "Paiement confirmé" (found by the P07 e2e). The modal refreshes the page when it is closed.
 */
function refresh(eventId: string) {
  revalidatePath(`/staff/evenements/${eventId}/paiements`);
  revalidatePath(`/staff/evenements/${eventId}/guichet`);
}

const lookup = <T extends Record<string, string>>(table: T, code: string, fallback: string): string =>
  (table as Record<string, string>)[code] ?? fallback;

/** A decision on a Mobile Money payment that did not settle by itself (RG-08): confirm or reject, always with a reason. */
export async function settlePayment(input: unknown): Promise<FinanceResult> {
  const parsed = settleSchema.safeParse(input);
  if (!parsed.success) return fail(t.verify.refusals.MOTIF_REQUIS);
  const { eventId, paymentId, action, reason, providerRef } = parsed.data;
  const auth = await authorize(eventId, ["finance"], { critical: true });
  if ("failure" in auth) return auth.failure;
  const { data, error } = await auth.context.supabase.rpc("finance_settle_payment", {
    p_payment_id: paymentId,
    p_action: action,
    p_reason: reason,
    p_provider_ref: providerRef || null,
  });
  if (error) return sentence(error);
  const row = data?.[0];
  if (!row) return fail(t.errors.generic);
  if (!row.ok) return fail(lookup(t.verify.refusals, row.code, t.errors.generic));
  return { ok: true, message: t.verify.done(row.decision ?? "") };
}

export async function requestRefund(input: unknown): Promise<FinanceResult> {
  const parsed = requestRefundSchema.safeParse(input);
  if (!parsed.success) return fail(t.errors.invalid);
  const { eventId, paymentId, reason, note, amountFcfa } = parsed.data;
  const auth = await authorize(eventId, ["finance"], { critical: true });
  if ("failure" in auth) return auth.failure;
  const { data, error } = await auth.context.supabase.rpc("request_refund", {
    p_payment_id: paymentId,
    p_reason: reason,
    p_note: note || null,
    p_amount: amountFcfa ?? null,
  });
  if (error) return sentence(error);
  const row = data?.[0];
  if (!row) return fail(t.errors.generic);
  if (!row.ok) return fail(lookup(t.refunds.refusals, row.code, t.errors.generic));
  return { ok: true, message: t.refunds.done.requested };
}

/** First or second approval. Above the threshold the first one leaves the refund waiting for another person. */
export async function approveRefund(input: unknown): Promise<FinanceResult> {
  const parsed = refundIdSchema.safeParse(input);
  if (!parsed.success) return fail(t.errors.invalid);
  const { eventId, refundId } = parsed.data;
  const auth = await authorize(eventId, ["finance"], { critical: true });
  if ("failure" in auth) return auth.failure;
  const { data, error } = await auth.context.supabase.rpc("approve_refund", { p_refund_id: refundId });
  if (error) return sentence(error);
  const row = data?.[0];
  if (!row) return fail(t.errors.generic);
  refresh(eventId);
  if (row.ok && row.code === "SECONDE_VALIDATION_REQUISE") return { ok: true, message: t.refunds.done.second };
  if (!row.ok) return fail(lookup(t.refunds.refusals, row.code, t.errors.generic));
  return { ok: true, message: t.refunds.done.approved };
}

export async function rejectRefund(input: unknown): Promise<FinanceResult> {
  const parsed = rejectRefundSchema.safeParse(input);
  if (!parsed.success) return fail(t.refunds.refusals.MOTIF_REQUIS);
  const { eventId, refundId, note } = parsed.data;
  const auth = await authorize(eventId, ["finance"], { critical: false });
  if ("failure" in auth) return auth.failure;
  const { data, error } = await auth.context.supabase.rpc("reject_refund", { p_refund_id: refundId, p_note: note });
  if (error) return sentence(error);
  const row = data?.[0];
  if (!row) return fail(t.errors.generic);
  if (!row.ok) return fail(lookup(t.refunds.refusals, row.code, t.errors.generic));
  return { ok: true, message: t.refunds.done.rejected };
}

/** The transfer was made by hand in the operator's portal: its reference closes the request. */
export async function markRefunded(input: unknown): Promise<FinanceResult> {
  const parsed = markRefundedSchema.safeParse(input);
  if (!parsed.success) return fail(t.refunds.refusals.REFERENCE_REQUISE);
  const { eventId, refundId, reference } = parsed.data;
  const auth = await authorize(eventId, ["finance"], { critical: true });
  if ("failure" in auth) return auth.failure;
  const { data, error } = await auth.context.supabase.rpc("mark_refunded", {
    p_refund_id: refundId,
    p_reference: reference,
  });
  if (error) return sentence(error);
  const row = data?.[0];
  if (!row) return fail(t.errors.generic);
  if (!row.ok) return fail(lookup(t.refunds.refusals, row.code, t.errors.generic));
  return { ok: true, message: t.refunds.done.paid };
}

/** Closing a cash after counting it: refused by the database when the closer is the agent who collected. */
export async function closeCashSession(input: unknown): Promise<FinanceResult> {
  const parsed = closeCashSchema.safeParse(input);
  if (!parsed.success) return fail(t.cash.invalidCount);
  const { eventId, sessionId, countedFcfa, note } = parsed.data;
  const auth = await authorize(eventId, ["finance", "event_manager"], { critical: true });
  if ("failure" in auth) return auth.failure;
  const { data, error } = await auth.context.supabase.rpc("close_cash_session", {
    p_session_id: sessionId,
    p_counted_fcfa: countedFcfa,
    p_note: note || null,
  });
  if (error) return sentence(error);
  const row = data?.[0];
  if (!row) return fail(t.errors.generic);
  if (!row.ok) return fail(lookup(t.cash.refusals, row.code, t.errors.generic));
  const gap = row.gap_fcfa ?? 0;
  return {
    ok: true,
    message: t.cash.result(
      formatFcfa(row.expected_fcfa ?? 0),
      formatFcfa(row.counted_fcfa ?? 0),
      gap,
      formatFcfa(Math.abs(gap)),
    ),
  };
}

/** The organization's limits: the manager of the organization only (the database checks the role). */
export async function savePaymentSettings(input: unknown): Promise<FinanceResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success || !validSettings(parsed.data)) return fail(t.settings.invalid);
  const { eventId, organizationId, doubleValidation, dailyCap, gapAlert } = parsed.data;
  const auth = await authorize(eventId, ["event_manager"], { critical: true });
  if ("failure" in auth) return auth.failure;
  const { error } = await auth.context.supabase.rpc("set_payment_settings", {
    p_organization_id: organizationId,
    p_double_validation_fcfa: doubleValidation,
    p_daily_cap_fcfa: dailyCap,
    p_cash_gap_alert_fcfa: gapAlert,
  });
  if (error) return sentence(error);
  refresh(eventId);
  return { ok: true, message: t.settings.saved };
}
