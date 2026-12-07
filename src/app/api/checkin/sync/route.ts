import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";
import { syncBody } from "@/server/checkin/schemas";
import { syncScans } from "@/server/checkin/service";

/** Door scans, in batches of 200 at most, replayed in timestamp order. Sending the same scan twice changes nothing. */
export function POST(request: Request) {
  return route({ name: "checkin_sync", body: syncBody }, async ({ body }) => {
    const context = await requireUser();
    return syncScans(context.supabase, body);
  })(request);
}
