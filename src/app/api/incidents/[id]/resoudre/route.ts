import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { incidentResolveBody } from "@/server/risks/schemas";
import { resolveIncident } from "@/server/risks/service";

export function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return route({ name: "incident_resolve", body: incidentResolveBody }, async ({ body }) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    if (!id.success) throw new AppError("VALIDATION");
    const context = await requireUser();
    await resolveIncident(context.supabase, id.data, body.resolution);
    return { ok: true };
  })(request);
}
