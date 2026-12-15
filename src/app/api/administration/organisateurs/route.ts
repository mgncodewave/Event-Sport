import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireRecentAuthentication, requireRole } from "@/server/auth/guards";

const decision = z.object({
  id: z.uuid(),
  approve: z.boolean(),
  note: z.string().trim().max(500).optional(),
});

/** E3: a platform admin accepts or refuses an organizer application; the rules (verified address, reason) are in the database. */
export const POST = route({ name: "organizer_applications", body: decision }, async ({ body }) => {
  const context = await requireRole(["platform_admin"]);
  requireRecentAuthentication(context);
  const { data, error } = await context.supabase.rpc("decide_organizer_application", {
    p_id: body.id,
    p_approve: body.approve,
    p_note: body.note || undefined,
  });
  if (error) throw new AppError(error.code === "P0002" ? "INTROUVABLE" : "INTERDIT");
  const result = data?.[0];
  if (!result?.ok) throw new AppError("CONFLIT", { fields: { code: result?.code ?? "unknown" } });
  return { ok: true as const };
});
