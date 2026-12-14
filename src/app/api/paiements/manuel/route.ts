import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";
import { declareManualPayment } from "@/server/payments/manual";
import { createProofStore, PROOF_MAX_BYTES } from "@/server/payments/proofs";

/** Payment methods of a file's event and the state of its manual payment, for the declaration panel. */
export function GET(request: Request) {
  return route({ name: "manual_payment_state" }, async () => {
    const { supabase } = await requireUser();
    const registrationId = z.uuid().safeParse(new URL(request.url).searchParams.get("registrationId"));
    if (!registrationId.success) throw new AppError("VALIDATION");
    const { data: reg } = await supabase
      .from("registrations")
      .select("id, event_id")
      .eq("id", registrationId.data)
      .maybeSingle();
    if (!reg) throw new AppError("INTROUVABLE");
    const [{ data: methods }, { data: payments }] = await Promise.all([
      supabase
        .from("payment_methods")
        .select("operator, receiver_number, holder_name, instructions")
        .eq("event_id", reg.event_id)
        .eq("active", true),
      supabase
        .from("payments")
        .select("id, status, created_at")
        .eq("registration_id", reg.id)
        .eq("provider", "manual")
        .order("created_at", { ascending: false })
        .limit(1),
    ]);
    const latest = payments?.[0];
    const { data: mp } = latest
      ? await supabase
          .from("manual_payments")
          .select("state, review_note, transaction_id, proof_path")
          .eq("payment_id", latest.id)
          .maybeSingle()
      : { data: null };
    return {
      methods: (methods ?? []).map((m) => ({
        operator: m.operator,
        receiverNumber: m.receiver_number,
        holderName: m.holder_name,
        instructions: m.instructions,
      })),
      current:
        latest && mp
          ? {
              paymentId: latest.id,
              state: mp.state,
              note: mp.review_note,
              transactionId: mp.transaction_id,
              hasProof: mp.proof_path !== null,
            }
          : null,
    };
  })(request);
}

const fieldsSchema = z.object({
  registrationId: z.uuid(),
  operator: z.enum(["airtel", "moov"]),
  transactionId: z.string().trim().min(6).max(24),
  payerMasked: z.string().trim().max(40).optional(),
});

/** Reads the file of a multipart form, refusing anything over the limit before it is held in memory twice. */
async function readProof(form: FormData): Promise<Uint8Array | null> {
  const file = form.get("proof");
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > PROOF_MAX_BYTES) throw new AppError("VALIDATION", { fields: { proof: "too_big" } });
  return new Uint8Array(await file.arrayBuffer());
}

/** S07 bis: the participant declares a payment sent by hand (transaction id and an optional proof). */
export function POST(request: Request) {
  return route({ name: "manual_payment_declare" }, async () => {
    const { supabase } = await requireUser();
    const form = await request.formData().catch(() => {
      throw new AppError("VALIDATION");
    });
    const parsed = fieldsSchema.safeParse({
      registrationId: form.get("registrationId"),
      operator: form.get("operator"),
      transactionId: form.get("transactionId"),
      payerMasked: form.get("payerMasked") || undefined,
    });
    if (!parsed.success) throw new AppError("VALIDATION");
    const proof = await readProof(form);
    return declareManualPayment(
      { supabase, store: createProofStore() },
      { ...parsed.data, payerMasked: parsed.data.payerMasked ?? null, proof },
    );
  })(request);
}
