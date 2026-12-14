import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { checkProof, type ProofStore } from "./proofs";

type Db = SupabaseClient<Database>;

export interface ManualResult {
  ok: boolean;
  code: string;
  paymentId: string | null;
}

/** Stores the proof (when there is one) under the file's own folder, or tells why it cannot be kept. */
async function storeProof(store: ProofStore, registrationId: string, bytes: Uint8Array | null): Promise<string | null> {
  if (!bytes) return null;
  const checked = checkProof(bytes);
  if (checked === "too_big") throw new AppError("VALIDATION", { fields: { proof: "too_big" } });
  if (checked === "bad_type") throw new AppError("VALIDATION", { fields: { proof: "bad_type" } });
  await store.ensureBucket();
  const path = `${registrationId}/${crypto.randomUUID()}.${checked.ext}`;
  await store.upload(path, bytes, checked.mime);
  return path;
}

/**
 * The participant declares a payment made by hand to the organizer's number. The amount is never taken from the
 * browser: the database uses the file's own figure. A proof that was stored but not used is removed.
 */
export async function declareManualPayment(
  deps: { supabase: Db; store: ProofStore },
  input: {
    registrationId: string;
    operator: "airtel" | "moov";
    transactionId: string;
    payerMasked: string | null;
    proof: Uint8Array | null;
  },
): Promise<ManualResult> {
  const path = await storeProof(deps.store, input.registrationId, input.proof);
  const { data, error } = await deps.supabase.rpc("declare_manual_payment", {
    p_registration_id: input.registrationId,
    p_operator: input.operator,
    p_transaction_id: input.transactionId,
    p_payer_masked: input.payerMasked ?? undefined,
    p_proof_path: path ?? undefined,
  });
  const row = data?.[0];
  if (error || !row || !row.ok) {
    if (path) await deps.store.remove(path).catch(() => {});
    if (error) {
      log.error("manual_declare_rpc_failed", { pg: error.code, detail: error.message.slice(0, 120) });
      throw new AppError(error.code === "P0002" ? "INTROUVABLE" : "ERREUR_INTERNE");
    }
    return { ok: false, code: row?.code ?? "ERREUR", paymentId: null };
  }
  return { ok: true, code: row.code, paymentId: row.payment_id };
}

/** The participant answers a request for information: a corrected transaction id and/or a new proof. */
export async function completeManualPayment(
  deps: { supabase: Db; store: ProofStore },
  input: { paymentId: string; registrationId: string; transactionId: string; proof: Uint8Array | null },
): Promise<ManualResult> {
  const path = await storeProof(deps.store, input.registrationId, input.proof);
  const { data, error } = await deps.supabase.rpc("complete_manual_payment", {
    p_payment_id: input.paymentId,
    p_transaction_id: input.transactionId,
    p_proof_path: path ?? undefined,
  });
  const row = data?.[0];
  if (error || !row || !row.ok) {
    if (path) await deps.store.remove(path).catch(() => {});
    if (error) throw new AppError(error.code === "P0002" ? "INTROUVABLE" : "ERREUR_INTERNE");
    return { ok: false, code: row?.code ?? "ERREUR", paymentId: null };
  }
  return { ok: true, code: row.code, paymentId: input.paymentId };
}

export type ReviewDecision = "confirm" | "reject" | "needs_info";

/** A person of the organizer's team decides. The database checks the role, the separation of duties and the state. */
export async function reviewManualPayment(
  supabase: Db,
  input: { paymentId: string; decision: ReviewDecision; note: string | null },
): Promise<{ ok: boolean; code: string }> {
  const { data, error } = await supabase.rpc("review_manual_payment", {
    p_payment_id: input.paymentId,
    p_decision: input.decision,
    p_note: input.note ?? undefined,
  });
  if (error) {
    if (error.code === "42501") throw new AppError("INTERDIT");
    throw new AppError(error.code === "P0002" ? "INTROUVABLE" : "ERREUR_INTERNE");
  }
  const row = data?.[0];
  return { ok: Boolean(row?.ok), code: row?.code ?? "ERREUR" };
}
