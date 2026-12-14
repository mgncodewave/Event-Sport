import "server-only";
import { log } from "@/lib/log";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type SecurityKind =
  "security.login" | "security.password_changed" | "security.mfa_enabled" | "security.mfa_disabled";

/**
 * Server side of the single entry point (private.notify in the database): raises a security notification, in the account
 * and by e-mail (never optional). A failure never blocks the sign-in that caused it; it is logged without personal data.
 */
export async function notifySecurity(userId: string, kind: SecurityKind, objectKey: string): Promise<void> {
  const { error } = await createSupabaseAdminClient().rpc("notify_profile", {
    p_profile_id: userId,
    p_kind: kind,
    p_object_key: objectKey,
  });
  if (error) log.warn("notify_security_failed", { kind, code: error.code });
}
