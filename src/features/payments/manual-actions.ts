"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { parseGabonNational } from "@/lib/phone";
import { requireRecentAuthentication, requireRole, type AuthContext } from "@/server/auth/guards";
import { sec_payments } from "@/messages/sections/payments";
import { methodSchema, verifySchema } from "./manual";
import type { FinanceResult } from "./finance-schemas";

const messages = { payments: sec_payments } as const;

const t = messages.payments.manualStaff;
const f = messages.payments.finance;
type PgError = { code?: string; message?: string };

const fail = (message: string, extra: { reauth?: boolean } = {}): FinanceResult & { ok: false } => ({
  ok: false,
  message,
  ...extra,
});

/** The roles for THIS event, and a recent sign-in for money decisions; the database decides again from the payment. */
async function authorize(
  eventId: string,
  roles: readonly ("finance" | "event_manager")[],
  critical: boolean,
): Promise<{ context: AuthContext } | { failure: FinanceResult & { ok: false } }> {
  try {
    const context = await requireRole(roles, { eventId });
    if (critical) requireRecentAuthentication(context);
    return { context };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    if (error.code === "REAUTHENTIFICATION_REQUISE") return { failure: fail(f.errors.reauth, { reauth: true }) };
    if (error.code === "INTERDIT") return { failure: fail(f.errors.forbidden) };
    return { failure: fail(f.errors.session) };
  }
}

function sentence(error: PgError): FinanceResult & { ok: false } {
  if (error.code === "42501") return fail(f.errors.forbidden);
  if (error.code === "P0002") return fail(f.errors.notFound);
  if (error.code === "22023") return fail(f.errors.invalid);
  log.error("manual_payment_action_failed", { reason: error.code ?? "unknown" });
  return fail(f.errors.generic);
}

const lookup = (table: Record<string, string>, code: string) => table[code] ?? f.errors.generic;

/** Confirm (with the amount really received), refuse, or ask for more. Never one's own file (checked in the database). */
export async function verifyManualPayment(input: unknown): Promise<FinanceResult> {
  const parsed = verifySchema.safeParse(input);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return fail(
      field === "received" ? t.refusals.MONTANT_REQUIS : field === "note" ? t.refusals.MOTIF_REQUIS : f.errors.invalid,
    );
  }
  const { eventId, paymentId, decision, received, note, acceptDifference } = parsed.data;
  const auth = await authorize(eventId, ["finance", "event_manager"], decision !== "needs_info");
  if ("failure" in auth) return auth.failure;
  const { data, error } = await auth.context.supabase.rpc("verify_manual_payment", {
    p_payment_id: paymentId,
    p_decision: decision,
    p_received: decision === "confirm" ? (received ?? null) : null,
    p_note: note || null,
    p_accept_difference: acceptDifference,
  });
  if (error) return sentence(error);
  const row = data?.[0];
  if (!row) return fail(f.errors.generic);
  if (!row.ok) return fail(lookup(t.refusals, row.code));
  const key = (decision === "confirm" ? (row.decision ?? "confirmed") : decision) as keyof typeof t.done;
  return { ok: true, message: t.done[key] ?? t.done.confirmed };
}

/** The number shown to participants for one operator. */
export async function savePaymentMethod(input: unknown): Promise<FinanceResult> {
  const parsed = methodSchema.safeParse(input);
  const phone = parsed.success ? parseGabonNational(parsed.data.phone) : null;
  if (!parsed.success || !phone) return fail(t.methods.invalid);
  const { eventId, operator, beneficiary, instructions, active } = parsed.data;
  const auth = await authorize(eventId, ["finance", "event_manager"], true);
  if ("failure" in auth) return auth.failure;
  const { error } = await auth.context.supabase.rpc("set_payment_method", {
    p_event_id: eventId,
    p_operator: operator,
    p_phone_e164: phone,
    p_beneficiary: beneficiary,
    p_instructions: instructions || null,
    p_active: active,
  });
  if (error) return sentence(error);
  revalidatePath(`/staff/evenements/${eventId}/paiements`);
  return { ok: true, message: t.methods.saved };
}

const voidSchema = z.object({ eventId: z.uuid(), receiptId: z.uuid(), reason: z.string().trim().min(5).max(500) });

/** A receipt is voided, never deleted: Finance only, with a reason kept in the audit log. */
export async function voidReceipt(input: unknown): Promise<FinanceResult> {
  const parsed = voidSchema.safeParse(input);
  if (!parsed.success) return fail(t.voidRefusals.MOTIF_REQUIS);
  const auth = await authorize(parsed.data.eventId, ["finance"], true);
  if ("failure" in auth) return auth.failure;
  const { data, error } = await auth.context.supabase.rpc("void_receipt", {
    p_receipt_id: parsed.data.receiptId,
    p_reason: parsed.data.reason,
  });
  if (error) return sentence(error);
  const row = data?.[0];
  if (!row?.ok) return fail(lookup(t.voidRefusals, row?.code ?? ""));
  return { ok: true, message: t.voidDone };
}
