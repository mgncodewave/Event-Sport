import "server-only";
import { DOCUMENT_BUCKET, DOCUMENT_MAX_BYTES, DOCUMENT_MIME_TYPES } from "@/features/documents/constants";
import { log } from "@/lib/log";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

/** What the module needs from the file store. The real one is below; the tests give a fake. */
export interface DocumentStorage {
  /** Creates the private bucket when the database migration could not (stack started without the storage service). */
  ensureBucket(): Promise<void>;
  /** An upload-only address for one path, short-lived. Nothing can be read with it. */
  signedUpload(path: string): Promise<{ token: string; path: string }>;
  download(path: string): Promise<Uint8Array | null>;
  upload(path: string, bytes: Uint8Array, contentType: string): Promise<void>;
  remove(paths: string[]): Promise<{ failed: string[] }>;
}

let bucketReady = false;

export function createDocumentStorage(): DocumentStorage {
  const admin = createSupabaseAdminClient();
  const bucket = () => admin.storage.from(DOCUMENT_BUCKET);
  return {
    async ensureBucket() {
      if (bucketReady) return;
      const existing = await admin.storage.getBucket(DOCUMENT_BUCKET);
      if (existing.data) {
        // Never public, whatever someone clicked in a console.
        if (existing.data.public) {
          await admin.storage.updateBucket(DOCUMENT_BUCKET, { public: false });
          log.error("documents_bucket_was_public", {});
        }
      } else {
        const created = await admin.storage.createBucket(DOCUMENT_BUCKET, {
          public: false,
          fileSizeLimit: DOCUMENT_MAX_BYTES,
          allowedMimeTypes: [...DOCUMENT_MIME_TYPES],
        });
        if (created.error && !/already exists|duplicate/i.test(created.error.message)) {
          log.error("documents_bucket_failed", { reason: created.error.message.slice(0, 80) });
          throw new Error("documents_bucket_failed");
        }
      }
      bucketReady = true;
    },
    async signedUpload(path) {
      const { data, error } = await bucket().createSignedUploadUrl(path);
      if (error || !data) throw new Error("documents_signed_upload_failed");
      return { token: data.token, path: data.path };
    },
    async download(path) {
      const { data, error } = await bucket().download(path);
      if (error || !data) return null;
      return new Uint8Array(await data.arrayBuffer());
    },
    async upload(path, bytes, contentType) {
      const { error } = await bucket().upload(path, bytes, { contentType, upsert: false, cacheControl: "0" });
      if (error) throw new Error("documents_upload_failed");
    },
    async remove(paths) {
      if (paths.length === 0) return { failed: [] };
      const { error } = await bucket().remove(paths);
      // A path that is already gone is not an error for the store; a failed call leaves every path in doubt.
      return { failed: error ? paths : [] };
    },
  };
}
