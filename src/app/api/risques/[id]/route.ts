import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { riskUpdateBody } from "@/server/risks/schemas";
import { updateRisk } from "@/server/risks/service";

export function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return route({ name: "risk_update", body: riskUpdateBody }, async ({ body }) => {
    const id = z.uuid().safeParse((await ctx.params).id);
    if (!id.success) throw new AppError("VALIDATION");
    const context = await requireUser();
    await updateRisk(context.supabase, id.data, body);
    return { ok: true };
  })(request);
}
