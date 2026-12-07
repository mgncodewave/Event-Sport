import { registrationOnlySchema } from "@/features/payments/schemas";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { paymentDeps } from "@/server/payments/context";

/** A free category needs no payment: the file is confirmed here and the (free) payment is recorded all the same. */
export const POST = route({ name: "payments_free", body: registrationOnlySchema }, async ({ body }) => {
  const context = await requireUser();
  const result = await paymentDeps(context).db.confirmFree(body.registrationId);
  if (result.error?.code === "P0002") throw new AppError("INTROUVABLE");
  if (result.error || !result.data) throw new AppError("ERREUR_INTERNE");
  return { ok: result.data.ok, code: result.data.code };
});
