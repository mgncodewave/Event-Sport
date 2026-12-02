import { route } from "@/lib/api/handler";
import { requireAal2, requireRecentAuthentication } from "@/server/auth/guards";
import { issueRecoveryCodes } from "@/server/auth/mfa";

/** Regenerates recovery codes: TOTP session and a re-authentication less than 5 minutes old. */
export const POST = route({ name: "auth.mfa.recovery_codes" }, async () => {
  const context = await requireAal2();
  requireRecentAuthentication(context);
  return { recoveryCodes: await issueRecoveryCodes(context.userId) };
});
