import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { ClaimedRow, OutboxDb } from "./worker";

/** The outbox functions are callable by the service role only. */
export function supabaseOutbox(admin: SupabaseClient<Database>): OutboxDb {
  return {
    async queueReminders(at) {
      const { data, error } = await admin.rpc("notifications_queue_reminders", { p_at: at.toISOString() });
      if (error) throw new Error("reminders_failed");
      return data ?? 0;
    },
    async claim(limit) {
      const { data, error } = await admin.rpc("notifications_claim", { p_limit: limit });
      if (error) throw new Error("claim_failed");
      return (data ?? []) as ClaimedRow[];
    },
    async mark(id, result, errorCode) {
      const { data, error } = await admin.rpc("notifications_mark", {
        p_id: id,
        p_result: result,
        p_error: errorCode ?? null,
      });
      if (error) throw new Error("mark_failed");
      return data ?? "ignored";
    },
    async housekeeping() {
      const { data } = await admin.rpc("notifications_housekeeping");
      return data ?? 0;
    },
  };
}
