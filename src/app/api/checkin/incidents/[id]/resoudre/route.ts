import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { resolveIncidentBody } from "@/server/checkin/schemas";
import { resolveIncident } from "@/server/checkin/service";

export function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return route({ name: "checkin_resolve_incident", body: resolveIncidentBody }, async ({ body }) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    if (!id.success) throw new AppError("VALIDATION");
    const context = await requireUser();
    await resolveIncident(context.supabase, id.data, body.resolution);
    return { ok: true };
  })(request);
}
