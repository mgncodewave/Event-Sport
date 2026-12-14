import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireAal2 } from "@/server/auth/guards";
import { reviewManualPayment } from "@/server/payments/manual";

const schema = z.object({
  decision: z.enum(["confirm", "reject", "needs_info"]),
  note: z.string().trim().max(300).optional(),
});

/** The organizer's team confirms, refuses or asks for more information. The database holds every rule. */
export function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return route({ name: "manual_payment_review", body: schema }, async ({ body }) => {
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success) throw new AppError("INTROUVABLE");
    const { supabase } = await requireAal2();
    return reviewManualPayment(supabase, { paymentId: id, decision: body.decision, note: body.note ?? null });
  })(request);
}
