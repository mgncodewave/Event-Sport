import { declareSchema, paidAtFromLocal } from "@/features/payments/manual";
import { route } from "@/lib/api/handler";
import { serverEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { maskPhone, parseGabonNational } from "@/lib/phone";
import { hashKey } from "@/lib/rate-limit";
import { requireUser } from "@/server/auth/guards";

/**
 * E2: the participant declares the transfer they made. The sender's number is never stored: only its masked form (to
 * recognise it) and a keyed hash (to flag one number paying for several files). The database checks ownership, the
 * state, the 5-declaration cap, the hourly limit and that no other payment of the event used this transaction.
 */
export const POST = route({ name: "payments_manual_declare", body: declareSchema }, async ({ body }) => {
  const context = await requireUser();
  const sender = parseGabonNational(body.senderPhone);
  if (!sender) throw new AppError("VALIDATION", { fields: { senderPhone: "invalid_phone" } });
  const paidAt = paidAtFromLocal(body.paidAt) as Date; // checked by the schema
  const { data, error } = await context.supabase.rpc("declare_manual_payment", {
    p_payment_id: body.paymentId,
    p_operator: body.operator,
    p_sender_masked: maskPhone(sender),
    p_sender_hash: await hashKey(`payment-sender:${sender}`, serverEnv().RATE_LIMIT_PEPPER),
    p_transaction_id: body.transactionId,
    p_paid_at: paidAt.toISOString(),
  });
  if (error) throw new AppError(error.code === "P0002" ? "INTROUVABLE" : "ERREUR_INTERNE");
  const row = data?.[0];
  if (!row) throw new AppError("ERREUR_INTERNE");
  return { ok: row.ok, code: row.code };
});
