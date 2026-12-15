import "server-only";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { rateRules } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { limit } from "./mfa";

/** E3 inputs. The password rule is the staff one (12 characters, doc 09). */
export const organizerSignupSchema = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().min(1).max(60),
  organizationName: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  password: z.string().min(12).max(200),
});
export const emailOnlySchema = z.object({ email: z.email().max(254) });

export const ORGANIZER_SIGNUP_KIND = "organizer";

/** Same limits whatever the address: a refusal for "too many" never says whether the address exists. */
export async function limitEmailLink(address: string, ip: string): Promise<void> {
  const key = address.trim().toLowerCase();
  await limit(rateRules.emailLinkPerIpHour, ip);
  await limit(rateRules.emailLinkDelay, key);
  await limit(rateRules.emailLinkPerAddressHour, key);
}

/**
 * Anti-enumeration (T-E3): every answer of these routes takes at least this long, so a known address and an unknown one
 * cannot be told apart by the delay either.
 */
export async function atLeast<T>(ms: number, work: Promise<T>): Promise<T> {
  const [result] = await Promise.all([work, new Promise((resolve) => setTimeout(resolve, ms))]);
  return result;
}

/**
 * A staff account created before E3 (or by an admin) has no "organizer" mark: its confirmation e-mail would leave as a
 * sign-in code. The mark only picks the e-mail template; it grants nothing.
 */
export async function markOrganizerAccount(userId: string): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user) throw new AppError("ERREUR_INTERNE");
  if (data.user.user_metadata?.signup_kind === ORGANIZER_SIGNUP_KIND) return;
  const { error: updateError } = await admin.auth.admin.updateUserById(userId, {
    user_metadata: { ...data.user.user_metadata, signup_kind: ORGANIZER_SIGNUP_KIND },
  });
  if (updateError) {
    log.error("organizer_mark_failed", { reason: updateError.code ?? "unknown" });
    throw new AppError("ERREUR_INTERNE");
  }
}

/**
 * Signed-out resend: the link template is chosen from the account metadata, so mark the account first when the address
 * belongs to an organizer application. Nothing is told to the caller either way (anti-enumeration).
 */
export async function markOrganizerByEmail(email: string): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { data: profile } = await admin.from("profiles").select("id").ilike("email", email.trim()).maybeSingle();
  if (!profile) return;
  // Staff accounts are created confirmed by an admin; an unconfirmed address here is an organizer application.
  const { data: application } = await admin
    .from("organizer_applications")
    .select("id")
    .eq("profile_id", profile.id)
    .maybeSingle();
  if (application) await markOrganizerAccount(profile.id);
}
