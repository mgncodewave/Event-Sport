import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { parseGabonNational } from "@/lib/phone";
import { verifyEmailLoginCode, verifyLoginCode } from "@/server/auth/otp";
import { otpDeps } from "@/server/auth/otp-deps";
import { requirePhoneLogin } from "@/server/auth/phone-login";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { notifySecurity } from "@/server/notifications/notify";

const body = z.union([
  z.object({ phone: z.string().max(32), code: z.string().max(12), email: z.undefined().optional() }),
  z.object({ email: z.string().trim().max(254), code: z.string().max(12), phone: z.undefined().optional() }),
]);
const emailSchema = z.email();

/**
 * S04 step 2: check the code and open the session (cookies set by the Supabase server client).
 * `returning` tells the screen whether the person already had a complete profile (sign-in) or is new (sign-up),
 * which is only revealed AFTER the code proved they own the identifier (no account enumeration, doc 09 §6.1).
 */
export const POST = route({ name: "auth.verify", body }, async ({ body }) => {
  const code = body.code.replace(/\s/g, "");
  if (body.email !== undefined) {
    if (!emailSchema.safeParse(body.email).success) throw new AppError("VALIDATION", { fields: { email: "format" } });
    await verifyEmailLoginCode(await otpDeps(), { email: body.email, code });
  } else {
    requirePhoneLogin();
    const phone = parseGabonNational(body.phone ?? "");
    if (!phone) throw new AppError("VALIDATION", { fields: { phone: "format" } });
    await verifyLoginCode(await otpDeps(), { phone, code });
  }

  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getClaims();
  const claims = auth?.claims as { sub?: string; session_id?: string } | undefined;
  if (claims?.sub) await notifySecurity(claims.sub, "security.login", claims.session_id ?? `login:${Date.now()}`);
  const { data } = await supabase.from("profiles").select("first_name, birth_date").maybeSingle();
  const complete = Boolean(data?.first_name && data.birth_date);
  return { next: complete ? "/profil" : "/profil?etape=identite", returning: complete };
});
