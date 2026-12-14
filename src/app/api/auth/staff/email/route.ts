import { z } from "zod";
import { route } from "@/lib/api/handler";
import { publicEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { rateRules } from "@/lib/rate-limit";
import { requireAal2, requireRecentAuthentication } from "@/server/auth/guards";
import { limit } from "@/server/auth/mfa";

const body = z.object({ email: z.email().max(254) });

/**
 * A staff member changes the e-mail address of their account. Supabase keeps the old address until the link sent to the NEW
 * one is opened, so the new address is verified at the moment it takes effect. Needs TOTP and a recent authentication.
 * The answer is the same whether the address is free, taken or refused (no way to probe which addresses have accounts).
 */
export const POST = route({ name: "auth.staff.email_change", body }, async ({ body }) => {
  const context = await requireAal2();
  requireRecentAuthentication(context);
  await limit(rateRules.staffEmailChangePerAccount, context.userId);
  const redirect = new URL("/auth/confirm", publicEnv().NEXT_PUBLIC_APP_URL);
  redirect.searchParams.set("suite", "/staff");
  const { error } = await context.supabase.auth.updateUser(
    { email: body.email },
    { emailRedirectTo: redirect.toString() },
  );
  if (error) log.warn("staff_email_change_refused", {});
  return { sent: true };
});
