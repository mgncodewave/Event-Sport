import "server-only";
import { publicEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { rateRules } from "@/lib/rate-limit";
import type { createSupabaseServerClient } from "@/lib/supabase/server";
import { limit } from "./mfa";

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

/**
 * Sends the "confirm your address" link of a staff account. The link ends on /auth/confirm, then on the staff sign-in page.
 * Limited to 3 an hour per address; a refusal of the limit or of the mail service is logged and never changes the answer.
 */
export async function sendVerificationLink(supabase: ServerClient, email: string): Promise<void> {
  try {
    await limit(rateRules.staffEmailLinkPerEmail, email.toLowerCase());
  } catch {
    return; // already sent recently: the person is told to look at their inbox either way
  }
  const redirect = new URL("/auth/confirm", publicEnv().NEXT_PUBLIC_APP_URL);
  redirect.searchParams.set("suite", "/staff/connexion");
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: redirect.toString() },
  });
  if (error) log.warn("staff_email_link_failed", {});
}
