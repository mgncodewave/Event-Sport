import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { rateRules } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { currentUser, limit, consumeRecoveryCode } from "@/server/auth/mfa";

const body = z.object({ code: z.string().min(10).max(20) });

/** Lost phone: after e-mail + password, a recovery code allows enrolling a new authenticator. */
export const POST = route({ name: "auth.mfa.recover", body }, async ({ body }) => {
  const supabase = await createSupabaseServerClient();
  const { userId } = await currentUser(supabase);
  await limit(rateRules.recoveryCodePerAccount, userId);
  if (!(await consumeRecoveryCode(userId, body.code)))
    throw new AppError("VALIDATION", { fields: { code: "invalid" } });
  return { next: "enroll" as const };
});
