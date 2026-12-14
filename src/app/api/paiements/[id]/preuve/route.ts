import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { createProofStore, PROOF_LINK_SECONDS } from "@/server/payments/proofs";

/** A 5-minute link to the proof of a manual payment, for its declarer or the organizer's team (checked by the database). */
export function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return route({ name: "manual_payment_proof" }, async () => {
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success) throw new AppError("INTROUVABLE");
    const { supabase } = await requireUser();
    const { data: path } = await supabase.rpc("manual_payment_proof_path", { p_payment_id: id });
    if (!path) throw new AppError("INTROUVABLE");
    const url = await createProofStore().signedUrl(path, PROOF_LINK_SECONDS);
    if (!url) throw new AppError("INTROUVABLE");
    return { url, expiresInSeconds: PROOF_LINK_SECONDS };
  })(request);
}
