import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { parseGabonNational } from "@/lib/phone";
import { clientIp } from "@/lib/request";
import { requestLoginCode } from "@/server/auth/otp";
import { otpDeps } from "@/server/auth/otp-deps";

const body = z.object({ phone: z.string().max(32) });

/** S04 step 1: send a login code. Same answer whether or not the number has an account. */
export const POST = route({ name: "auth.otp", body }, async ({ body, request }) => {
  const phone = parseGabonNational(body.phone);
  if (!phone) throw new AppError("VALIDATION", { fields: { phone: "format" } });
  return requestLoginCode(await otpDeps(), { phone, ip: clientIp(request) });
});
