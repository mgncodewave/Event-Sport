import { registrationOnlySchema } from "@/features/payments/schemas";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { paymentDeps } from "@/server/payments/context";

/**
 * S15: the agent at the desk collects cash for a reserved file. The amount is the file's, never typed. The database
 * checks the agent's role for THIS event and the open session, then writes the payment, the file's new state and the
 * numbered receipt in one transaction.
 */
export const POST = route({ name: "desk_collect", body: registrationOnlySchema }, async ({ body }) => {
  const context = await requireUser();
  const result = await paymentDeps(context).db.recordCash(body.registrationId);
  if (result.error?.code === "42501") throw new AppError("INTERDIT");
  if (result.error?.code === "P0002") throw new AppError("INTROUVABLE");
  if (result.error || !result.data) throw new AppError("ERREUR_INTERNE");
  const row = result.data;
  return {
    ok: row.ok,
    code: row.code,
    paymentId: row.payment_id,
    receiptNumber: row.receipt_number,
    amountFcfa: row.amount_fcfa,
  };
});
