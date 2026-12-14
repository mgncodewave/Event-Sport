import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { rateRules } from "@/lib/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { currentUser, issueRecoveryCodes, limit, totpFactors } from "@/server/auth/mfa";
import { notifySecurity } from "@/server/notifications/notify";

const body = z.object({ code: z.string().regex(/^\d{6}$/) });

/**
 * Verifies a TOTP code: completes enrolment (returns recovery codes once), opens an aal2 session,
 * or re-authenticates before a critical action (refreshes the `amr` timestamp).
 */
export const POST = route({ name: "auth.mfa.verify", body }, async ({ body }) => {
  const supabase = await createSupabaseServerClient();
  const { userId, aal } = await currentUser(supabase);
  await limit(rateRules.totpVerifyPerAccount, userId);

  const { verified, unverified } = await totpFactors(supabase);
  const factor = verified[0] ?? unverified[0];
  if (!factor) throw new AppError("CONFLIT");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: body.code });
  if (error) throw new AppError("VALIDATION", { fields: { code: "invalid" } });

  const firstEnrolment = factor.status !== "verified";
  // E1 security messages (always by e-mail): the second factor turned on, or a staff sign-in completed.
  if (firstEnrolment) await notifySecurity(userId, "security.mfa_enabled", factor.id);
  else if (aal !== "aal2") await notifySecurity(userId, "security.login", await sessionKey(supabase));
  return { verified: true, recoveryCodes: firstEnrolment ? await issueRecoveryCodes(userId) : null };
});

async function sessionKey(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>): Promise<string> {
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims as { session_id?: string; iat?: number } | undefined;
  return claims?.session_id ?? `iat:${claims?.iat ?? Date.now()}`;
}
