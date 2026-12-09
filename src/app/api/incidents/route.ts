import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";
import { incidentCreateBody } from "@/server/risks/schemas";
import { createIncident } from "@/server/risks/service";

export const POST = route({ name: "incident_create", body: incidentCreateBody }, async ({ body }) => {
  const context = await requireUser();
  return { id: await createIncident(context.supabase, body) };
});
