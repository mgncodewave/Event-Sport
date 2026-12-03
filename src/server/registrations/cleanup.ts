import "server-only";
import { log } from "@/lib/log";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { CATALOG_TAG } from "@/server/catalog/tags";
import { updateTag } from "next/cache";

/**
 * Housekeeping: holds that ran out become `expired`, drafts untouched for 24 hours become `abandoned` (doc 01 §6).
 * Reading never depends on it (an elapsed hold is read as expired and does not count as a seat), so a late or failed
 * run costs nothing but a tidy history.
 */
export async function cleanupRegistrations(): Promise<{ expired: number; abandoned: number }> {
  const { data, error } = await createSupabaseAdminClient().rpc("registrations_cleanup");
  if (error) {
    log.error("registrations_cleanup_failed", { reason: error.code ?? "unknown" });
    throw new Error("registrations_cleanup_failed");
  }
  const row = data?.[0] ?? { expired: 0, abandoned: 0 };
  if (row.expired > 0) updateTag(CATALOG_TAG);
  return row;
}
