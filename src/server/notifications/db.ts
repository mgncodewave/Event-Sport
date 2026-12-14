import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { NotifyDb } from "./notify";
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

/** In-app + e-mail entry point of notify(): service role only. */
export function supabaseNotifyDb(admin: SupabaseClient<Database>): NotifyDb {
  return {
    async notifyProfile(a) {
      const { data, error } = await admin.rpc("notify_profile", {
        p_profile_id: a.profileId,
        p_kind: a.kind,
        p_dedupe_key: a.dedupeKey,
        p_category: a.category,
        p_title: a.title,
        p_body: a.body,
        p_href: a.href,
        p_event_id: a.eventId ?? undefined,
        p_email_lines: a.emailLines,
      });
      if (error) throw new Error("notify_failed");
      return data ?? null;
    },
  };
}
