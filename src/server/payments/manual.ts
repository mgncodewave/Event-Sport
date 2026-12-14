import "server-only";
import { randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  PROOF_BUCKET,
  PROOF_MAX_BYTES,
  PROOF_MIME_TYPES,
  type ManualPaymentView,
  type Operator,
  type PaymentMethodView,
} from "@/features/payments/manual";
import { log } from "@/lib/log";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { detectKind, KIND_MIME } from "@/server/documents/sniff";

type Client = SupabaseClient<Database>;

/** The organizer's active numbers for an event (row security: participants of the event and its staff). */
export async function loadPaymentMethods(client: Client, eventId: string): Promise<PaymentMethodView[]> {
  const { data } = await client
    .from("payment_methods")
    .select("operator, phone_e164, beneficiary_name, instructions")
    .eq("event_id", eventId)
    .eq("active", true)
    .order("operator");
  return (data ?? []).map((row) => ({
    operator: row.operator,
    phone: row.phone_e164,
    beneficiary: row.beneficiary_name,
    instructions: row.instructions,
  }));
}

/** Every number of an event, active or not, for its finance screen. */
export async function loadAllPaymentMethods(client: Client, eventId: string) {
  const { data } = await client
    .from("payment_methods")
    .select("operator, phone_e164, beneficiary_name, instructions, active")
    .eq("event_id", eventId);
  return data ?? [];
}

const OPEN = ["awaiting_payment", "declared", "needs_info", "rejected"] as const;

/** The open manual payment of a file (a balance after a partial payment included), with the file's deadline. */
export async function loadManualPayment(
  client: Client,
  registrationId: string,
  deadline: string | null,
): Promise<ManualPaymentView | null> {
  const { data } = await client
    .from("payments")
    .select("id, status, amount_fcfa, unique_reference, operator, transaction_id, decision_note, declaration_count")
    .eq("registration_id", registrationId)
    .eq("mode", "manual")
    .in("status", [...OPEN])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    status: data.status as ManualPaymentView["status"],
    amountFcfa: data.amount_fcfa,
    reference: data.unique_reference,
    deadline,
    operator: data.operator,
    transactionId: data.transaction_id,
    decisionNote: data.decision_note,
    declarationCount: data.declaration_count,
  };
}

/** What a partial payment already brought in: the participant sees it next to the balance. */
export async function loadManualReceived(client: Client, registrationId: string): Promise<number> {
  const { data } = await client
    .from("payments")
    .select("received_amount_fcfa, amount_fcfa")
    .eq("registration_id", registrationId)
    .eq("mode", "manual")
    .eq("status", "confirmed");
  return (data ?? []).reduce((sum, row) => sum + (row.received_amount_fcfa ?? row.amount_fcfa), 0);
}

let bucketReady = false;

async function ensureBucket(admin: Client): Promise<void> {
  if (bucketReady) return;
  const existing = await admin.storage.getBucket(PROOF_BUCKET);
  if (existing.data) {
    if (existing.data.public) {
      await admin.storage.updateBucket(PROOF_BUCKET, { public: false });
      log.error("proofs_bucket_was_public", {});
    }
  } else {
    const created = await admin.storage.createBucket(PROOF_BUCKET, {
      public: false,
      fileSizeLimit: PROOF_MAX_BYTES,
      allowedMimeTypes: [...PROOF_MIME_TYPES],
    });
    if (created.error && !/already exists|duplicate/i.test(created.error.message))
      throw new Error("proofs_bucket_failed");
  }
  bucketReady = true;
}

export type ProofResult = { ok: true } | { ok: false; code: "TROP_LOURD" | "TYPE_REFUSE" | "INTROUVABLE" };

/**
 * Stores the screenshot of a transfer: the real type from its first bytes (never the name or the browser's word), at
 * most 1 MB, under a random name in a private bucket. The database then checks the payment is the account's own.
 */
export async function storeProof(
  client: Client,
  input: { userId: string; paymentId: string; bytes: Uint8Array },
): Promise<ProofResult> {
  if (input.bytes.length === 0 || input.bytes.length > PROOF_MAX_BYTES) return { ok: false, code: "TROP_LOURD" };
  const kind = detectKind(input.bytes);
  if (kind !== "jpeg" && kind !== "png" && kind !== "webp") return { ok: false, code: "TYPE_REFUSE" };
  // Row security: only the owner (or the event's checkers, who never upload) can read the payment.
  const { data: payment } = await client
    .from("payments")
    .select("id, registration_id")
    .eq("id", input.paymentId)
    .maybeSingle();
  if (!payment) return { ok: false, code: "INTROUVABLE" };

  const admin = createSupabaseAdminClient();
  await ensureBucket(admin);
  const extension = kind === "jpeg" ? "jpg" : kind;
  const path = `${payment.registration_id}/${payment.id}/${randomBytes(16).toString("hex")}.${extension}`;
  const uploaded = await admin.storage
    .from(PROOF_BUCKET)
    .upload(path, input.bytes, { contentType: KIND_MIME[kind], upsert: false, cacheControl: "0" });
  if (uploaded.error) throw new Error("proof_upload_failed");
  const recorded = await admin.rpc("record_payment_proof", {
    p_payment_id: payment.id,
    p_user_id: input.userId,
    p_path: path,
    p_content_type: KIND_MIME[kind],
    p_size: input.bytes.length,
  });
  if (recorded.error) {
    await admin.storage.from(PROOF_BUCKET).remove([path]);
    return { ok: false, code: "INTROUVABLE" };
  }
  return { ok: true };
}

/** A 5-minute link to the latest screenshot of a payment, for whoever row security lets read it. */
export async function proofLink(client: Client, paymentId: string): Promise<string | null> {
  const { data } = await client
    .from("payment_proofs")
    .select("storage_path")
    .eq("payment_id", paymentId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const signed = await createSupabaseAdminClient().storage.from(PROOF_BUCKET).createSignedUrl(data.storage_path, 300);
  return signed.data?.signedUrl ?? null;
}

export type { Operator };
