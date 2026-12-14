import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { completeManualPayment } from "@/server/payments/manual";
import { createProofStore, PROOF_MAX_BYTES } from "@/server/payments/proofs";

const schema = z.object({ transactionId: z.string().trim().min(6).max(24) });

/** The participant answers "more information needed": corrected transaction id and/or a new proof. */
export function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return route({ name: "manual_payment_complete" }, async () => {
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success) throw new AppError("INTROUVABLE");
    const { supabase } = await requireUser();
    const form = await request.formData().catch(() => {
      throw new AppError("VALIDATION");
    });
    const parsed = schema.safeParse({ transactionId: form.get("transactionId") });
    if (!parsed.success) throw new AppError("VALIDATION");
    const { data: payment } = await supabase.from("payments").select("registration_id").eq("id", id).maybeSingle();
    if (!payment) throw new AppError("INTROUVABLE");
    const file = form.get("proof");
    let proof: Uint8Array | null = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > PROOF_MAX_BYTES) throw new AppError("VALIDATION", { fields: { proof: "too_big" } });
      proof = new Uint8Array(await file.arrayBuffer());
    }
    return completeManualPayment(
      { supabase, store: createProofStore() },
      { paymentId: id, registrationId: payment.registration_id, transactionId: parsed.data.transactionId, proof },
    );
  })(request);
}
