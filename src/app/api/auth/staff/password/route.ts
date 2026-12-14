import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { rateRules } from "@/lib/rate-limit";
import { clientIp } from "@/lib/request";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sendVerificationLink } from "@/server/auth/email-verification";
import { limit, totpFactors } from "@/server/auth/mfa";

const body = z.object({ email: z.email().max(254), password: z.string().min(1).max(200) });

/** Staff step 1: e-mail + password (doc 09 §6.2). Then TOTP enrolment or verification. */
export const POST = route({ name: "auth.staff.password", body }, async ({ body, request }) => {
  await limit(rateRules.staffPasswordPerIp, clientIp(request));
  await limit(rateRules.staffPasswordPerEmail, body.email.toLowerCase());

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email: body.email, password: body.password });
  // Auth checks the password BEFORE the confirmation, so this code only appears for a right password: saying why leaks nothing.
  if (error?.code === "email_not_confirmed") {
    await sendVerificationLink(supabase, body.email);
    return { step: "email" as const };
  }
  if (error) throw new AppError("VALIDATION", { fields: { credentials: "invalid" } });

  const { data: isStaff } = await supabase.rpc("has_staff_grant");
  if (!isStaff) {
    await supabase.auth.signOut({ scope: "local" });
    throw new AppError("INTERDIT");
  }
  const { data: emailVerified } = await supabase.rpc("my_email_verified");
  if (!emailVerified) {
    // The password was right, so saying why is not a leak. A new link goes out (3 an hour); no session is kept.
    await sendVerificationLink(supabase, body.email);
    await supabase.auth.signOut({ scope: "local" });
    return { step: "email" as const };
  }
  const { verified } = await totpFactors(supabase);
  return { step: verified.length ? ("verify" as const) : ("enroll" as const) };
});
