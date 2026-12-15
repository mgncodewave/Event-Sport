import { route } from "@/lib/api/handler";
import { log } from "@/lib/log";
import { clientIp } from "@/lib/request";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import {
  atLeast,
  limitEmailLink,
  ORGANIZER_SIGNUP_KIND,
  organizerSignupSchema,
} from "@/server/auth/email-verification";

/**
 * E3: an organizer asks for an account. Supabase sends the confirmation link (send-email hook); the application is
 * recorded and reaches the admins once the address is confirmed. The answer is the same whether the address already
 * has an account or not (content and delay): nothing tells a visitor who is registered.
 */
export const POST = route({ name: "organizer.signup", body: organizerSignupSchema }, async ({ body, request }) => {
  await limitEmailLink(body.email, clientIp(request));
  await atLeast(
    800,
    (async () => {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.auth.signUp({
        email: body.email,
        password: body.password,
        options: {
          data: { signup_kind: ORGANIZER_SIGNUP_KIND, first_name: body.firstName, last_name: body.lastName },
        },
      });
      // An address already registered comes back without identity (Supabase hides it): no application for it.
      const user = data.user;
      if (error || !user || (user.identities?.length ?? 0) === 0) {
        if (error) log.warn("organizer_signup_refused", { reason: error.code ?? "unknown" });
        return;
      }
      const admin = createSupabaseAdminClient();
      await admin.from("profiles").update({ first_name: body.firstName, last_name: body.lastName }).eq("id", user.id);
      const { error: recordError } = await admin.rpc("record_organizer_application", {
        p_profile_id: user.id,
        p_organization_name: body.organizationName,
      });
      if (recordError) log.error("organizer_application_failed", { reason: recordError.code ?? "unknown" });
    })(),
  );
  return { ok: true as const };
});
