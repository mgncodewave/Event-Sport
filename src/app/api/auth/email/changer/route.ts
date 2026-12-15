import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { clientIp } from "@/lib/request";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { emailOnlySchema, limitEmailLink, markOrganizerAccount } from "@/server/auth/email-verification";
import { requireRecentAuthentication, requireUser } from "@/server/auth/guards";

/**
 * E3: change of address. A verified address changes only once both addresses confirm (Supabase double confirmation,
 * the old one is warned). An address never verified protects nothing: it is replaced and the new one gets the link.
 */
export const POST = route({ name: "auth.email.change", body: emailOnlySchema }, async ({ body, request }) => {
  const context = await requireUser();
  requireRecentAuthentication(context);
  await limitEmailLink(body.email, clientIp(request));
  const { data } = await context.supabase.rpc("my_email_status");
  const status = data?.[0];
  if (!status) throw new AppError("NON_AUTHENTIFIE");
  if (status.email?.toLowerCase() === body.email.toLowerCase()) return { ok: true as const };

  if (status.verified) {
    const { error } = await context.supabase.auth.updateUser({ email: body.email });
    if (error) {
      log.warn("email_change_refused", { reason: error.code ?? "unknown" });
      throw new AppError("VALIDATION", { fields: { email: "unavailable" } });
    }
    return { ok: true as const };
  }

  await markOrganizerAccount(context.userId);
  const admin = createSupabaseAdminClient();
  const { error } = await admin.auth.admin.updateUserById(context.userId, { email: body.email });
  if (error) {
    log.warn("email_correction_refused", { reason: error.code ?? "unknown" });
    throw new AppError("VALIDATION", { fields: { email: "unavailable" } });
  }
  const { error: sendError } = await context.supabase.auth.resend({ type: "signup", email: body.email });
  if (sendError) log.warn("email_link_resend_refused", { reason: sendError.code ?? "unknown" });
  return { ok: true as const };
});
