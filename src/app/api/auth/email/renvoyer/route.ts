import { route } from "@/lib/api/handler";
import { log } from "@/lib/log";
import { clientIp } from "@/lib/request";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  atLeast,
  emailOnlySchema,
  limitEmailLink,
  markOrganizerAccount,
  markOrganizerByEmail,
} from "@/server/auth/email-verification";
import { getAuthContext } from "@/server/auth/guards";

/**
 * E3: a new confirmation link. Signed in: always to the account's own address (the one in the body is ignored).
 * Signed out: to the address typed, same answer whether it is pending, verified or unknown.
 */
export const POST = route({ name: "auth.email.resend", body: emailOnlySchema.partial() }, async ({ body, request }) => {
  const context = await getAuthContext();
  const supabase = context?.supabase ?? (await createSupabaseServerClient());
  let email = body.email ?? null;
  if (context) {
    const { data } = await supabase.rpc("my_email_status");
    const status = data?.[0];
    if (!status?.email || status.verified) return { ok: true as const };
    email = status.email;
    await markOrganizerAccount(context.userId);
  }
  if (!email) return { ok: true as const };
  await limitEmailLink(email, clientIp(request));
  const address = email;
  await atLeast(
    800,
    (async () => {
      if (!context) await markOrganizerByEmail(address);
      const { error } = await supabase.auth.resend({ type: "signup", email: address });
      if (error) log.warn("email_link_resend_refused", { reason: error.code ?? "unknown" });
    })(),
  );
  return { ok: true as const };
});
