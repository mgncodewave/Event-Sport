import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { parseGabonNational } from "@/lib/phone";
import { clientIp } from "@/lib/request";
import { requestEmailLoginCode, requestLoginCode } from "@/server/auth/otp";
import { otpDeps } from "@/server/auth/otp-deps";
import { requirePhoneLogin } from "@/server/auth/phone-login";

/** One identifier: a phone number (code by SMS) or an e-mail address (code by e-mail). */
const body = z.union([
  z.object({ phone: z.string().max(32), email: z.undefined().optional() }),
  z.object({ email: z.string().trim().max(254), phone: z.undefined().optional() }),
]);
const emailSchema = z.email();

/** S04 step 1: send a sign-in code. Same answer whether or not the identifier already has an account. */
export const POST = route({ name: "auth.otp", body }, async ({ body, request }) => {
  if (body.email !== undefined) {
    if (!emailSchema.safeParse(body.email).success) throw new AppError("VALIDATION", { fields: { email: "format" } });
    return requestEmailLoginCode(await otpDeps(), { email: body.email, ip: clientIp(request) });
  }
  requirePhoneLogin();
  const phone = parseGabonNational(body.phone ?? "");
  if (!phone) throw new AppError("VALIDATION", { fields: { phone: "format" } });
  return requestLoginCode(await otpDeps(), { phone, ip: clientIp(request) });
});
