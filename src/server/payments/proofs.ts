import "server-only";
import { log } from "@/lib/log";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { detectKind } from "@/server/documents/sniff";

export const PROOF_BUCKET = "payment-proofs";
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;
export const PROOF_LINK_SECONDS = 300;

const KINDS = {
  jpeg: { ext: "jpg", mime: "image/jpeg" },
  png: { ext: "png", mime: "image/png" },
  pdf: { ext: "pdf", mime: "application/pdf" },
} as const;

/** What the file REALLY is (first bytes), never what the browser says. Only a photo or a PDF is accepted. */
export function checkProof(bytes: Uint8Array): { ext: string; mime: string } | "too_big" | "bad_type" {
  if (bytes.length === 0) return "bad_type";
  if (bytes.length > PROOF_MAX_BYTES) return "too_big";
  const kind = detectKind(bytes);
  if (kind === "jpeg" || kind === "png" || kind === "pdf") return KINDS[kind];
  return "bad_type";
}

/** What the module needs from the private file store. The real one is below; tests give a fake. */
export interface ProofStore {
  ensureBucket(): Promise<void>;
  upload(path: string, bytes: Uint8Array, mime: string): Promise<void>;
  remove(path: string): Promise<void>;
  signedUrl(path: string, seconds: number): Promise<string | null>;
}

let bucketReady = false;

export function createProofStore(): ProofStore {
  const admin = createSupabaseAdminClient();
  const bucket = () => admin.storage.from(PROOF_BUCKET);
  return {
    async ensureBucket() {
      if (bucketReady) return;
      const existing = await admin.storage.getBucket(PROOF_BUCKET);
      if (existing.data) {
        if (existing.data.public) await admin.storage.updateBucket(PROOF_BUCKET, { public: false });
      } else {
        const created = await admin.storage.createBucket(PROOF_BUCKET, {
          public: false,
          fileSizeLimit: PROOF_MAX_BYTES,
          allowedMimeTypes: ["image/jpeg", "image/png", "application/pdf"],
        });
        if (created.error && !/already exists|duplicate/i.test(created.error.message)) {
          log.error("proof_bucket_failed", {});
          throw new Error("proof_bucket_failed");
        }
      }
      bucketReady = true;
    },
    async upload(path, bytes, mime) {
      const { error } = await bucket().upload(path, bytes, { contentType: mime, upsert: false, cacheControl: "0" });
      if (error) throw new Error("proof_upload_failed");
    },
    async remove(path) {
      await bucket().remove([path]);
    },
    async signedUrl(path, seconds) {
      const { data, error } = await bucket().createSignedUrl(path, seconds);
      return error || !data ? null : data.signedUrl;
    },
  };
}
