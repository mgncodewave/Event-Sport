import { startManualSchema } from "@/features/payments/manual";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";

/**
 * E2: the owner of a file chooses to pay by transfer to the organizer's number. The database checks the file is theirs,
 * still held and not free, gives the payment its reference and deadline, and holds the seat until then.
 */
export const POST = route({ name: "payments_manual_start", body: startManualSchema }, async ({ body }) => {
  const context = await requireUser();
  const { data, error } = await context.supabase.rpc("start_manual_payment", {
    p_registration_id: body.registrationId,
  });
  if (error) throw new AppError(error.code === "P0002" ? "INTROUVABLE" : "ERREUR_INTERNE");
  const row = data?.[0];
  if (!row) throw new AppError("ERREUR_INTERNE");
  return { ok: row.ok, code: row.code, paymentId: row.payment_id };
});
