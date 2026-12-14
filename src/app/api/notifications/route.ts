import { z } from "zod";
import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";
import { loadInbox } from "@/server/notifications/inbox";

/** The bell: latest notifications and the unread count of the signed-in person (polled every 60 s as a fallback). */
export function GET(request: Request) {
  return route({ name: "notifications_list" }, async () => {
    const { supabase, userId } = await requireUser();
    return loadInbox(supabase, userId);
  })(request);
}

const markSchema = z.object({ id: z.number().int().positive().optional() });

/** Marks one notification (id) or all of them (no id) as read. */
export function POST(request: Request) {
  return route({ name: "notifications_read", body: markSchema }, async ({ body }) => {
    const { supabase } = await requireUser();
    if (body.id) {
      await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", body.id)
        .is("read_at", null);
    } else {
      await supabase.rpc("notifications_mark_all_read");
    }
    return { ok: true };
  })(request);
}
