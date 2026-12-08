import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";
import { enrolBody } from "@/server/checkin/schemas";
import { enrolDevice } from "@/server/checkin/service";

/** A phone declares itself for one event. The agent needs a door or manager role on that event (checked by the database). */
export function POST(request: Request) {
  return route({ name: "checkin_enrol", body: enrolBody }, async ({ body }) => {
    const context = await requireUser();
    return enrolDevice(context.supabase, body.eventId, body.label);
  })(request);
}
