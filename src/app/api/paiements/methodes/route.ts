import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireAal2 } from "@/server/auth/guards";

const schema = z.object({
  eventId: z.uuid(),
  operator: z.enum(["airtel", "moov"]),
  receiverNumber: z.string().trim().min(8).max(24),
  holderName: z.string().trim().min(2).max(80),
  instructions: z.string().trim().max(400).optional(),
  active: z.boolean(),
});

/** The organizer's team sets the number participants pay to for an operator. */
export function PUT(request: Request) {
  return route({ name: "payment_method_save", body: schema }, async ({ body }) => {
    const { supabase } = await requireAal2();
    const { error } = await supabase.rpc("save_payment_method", {
      p_event_id: body.eventId,
      p_operator: body.operator,
      p_receiver_number: body.receiverNumber,
      p_holder_name: body.holderName,
      p_instructions: body.instructions ?? undefined,
      p_active: body.active,
    });
    if (error) throw new AppError(error.code === "42501" ? "INTERDIT" : "ERREUR_INTERNE");
    return { ok: true };
  })(request);
}
