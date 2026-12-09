import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";
import { supervisorPinBody } from "@/server/checkin/schemas";
import { setSupervisorPin } from "@/server/checkin/service";

/** Sets the supervisor PIN of an event (entry by waiver when the network is down). Managers only (the database checks). */
export function POST(request: Request) {
  return route({ name: "checkin_supervisor_pin", body: supervisorPinBody }, async ({ body }) => {
    const context = await requireUser();
    await setSupervisorPin(context.supabase, body.eventId, body.pin);
    return { ok: true };
  })(request);
}
