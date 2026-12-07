import { initiateSchema } from "@/features/payments/schemas";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { parseGabonNational } from "@/lib/phone";
import { requireUser } from "@/server/auth/guards";
import { paymentDeps } from "@/server/payments/context";
import { initiatePayment } from "@/server/payments/flows";

/**
 * S07: the owner of a file asks to pay it by Mobile Money. The amount, the file's state and the deadline come from the
 * database; the number is only used to send the request to the phone and is never stored (SEC-14).
 */
export const POST = route({ name: "payments_initiate", body: initiateSchema }, async ({ body }) => {
  const context = await requireUser();
  const msisdn = parseGabonNational(body.msisdn);
  if (!msisdn) throw new AppError("VALIDATION", { fields: { msisdn: "invalid_phone" } });
  return initiatePayment(paymentDeps(context), {
    userId: context.userId,
    registrationId: body.registrationId,
    operator: body.operator,
    msisdn,
  });
});
