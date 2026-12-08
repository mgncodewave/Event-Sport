import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { revokeDevice } from "@/server/checkin/service";

/** Remote revocation (SEC-20): the next sync or list download of that phone is refused, and it wipes itself. */
export function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return route({ name: "checkin_revoke_device" }, async () => {
    const id = z.uuid().safeParse((await ctx.params).id);
    if (!id.success) throw new AppError("VALIDATION");
    const context = await requireUser();
    await revokeDevice(context.supabase, id.data);
    return { ok: true };
  })(request);
}
