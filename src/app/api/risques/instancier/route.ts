import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";
import { instantiateBody } from "@/server/risks/schemas";
import { instantiateRisks } from "@/server/risks/service";

export const POST = route({ name: "risks_instantiate", body: instantiateBody }, async ({ body }) => {
  const context = await requireUser();
  return { added: await instantiateRisks(context.supabase, body.eventId) };
});
