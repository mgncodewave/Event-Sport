import { vi } from "vitest";
import type { DocumentsDb } from "../db";
import type { DocumentStorage } from "../storage";

/** In-memory file store that records what was written and removed. */
export function fakeStorage(initial: Record<string, Uint8Array> = {}) {
  const files = new Map<string, Uint8Array>(Object.entries(initial));
  const removed: string[] = [];
  const failingPaths = new Set<string>();
  const storage: DocumentStorage = {
    ensureBucket: vi.fn(async () => {}),
    signedUpload: vi.fn(async (path: string) => ({ token: "upload-token", path })),
    download: vi.fn(async (path: string) => files.get(path) ?? null),
    upload: vi.fn(async (path: string, bytes: Uint8Array) => {
      files.set(path, bytes);
    }),
    remove: vi.fn(async (paths: string[]) => {
      const failed: string[] = [];
      for (const path of paths) {
        if (failingPaths.has(path)) failed.push(path);
        else {
          files.delete(path);
          removed.push(path);
        }
      }
      return { failed };
    }),
  };
  return { storage, files, removed, failingPaths };
}

const ok = <T>(data: T) => ({ data, error: null });

/** A database where every call succeeds with plausible data unless a test replaces it. */
export function fakeDb(overrides: Partial<DocumentsDb> = {}): DocumentsDb {
  return {
    startUpload: vi.fn(async () => ok({ document_id: "doc-1", upload_path: "user-1/reg-1/doc-1.part" })),
    uploadInfo: vi.fn(async () =>
      ok({
        registration_id: "reg-1",
        type: "identity" as const,
        status: "uploading",
        storage_path: "user-1/reg-1/doc-1.part",
      }),
    ),
    finalize: vi.fn(async () => ok("documents_review" as const)),
    discard: vi.fn(async () => ok<string | null>("user-1/reg-1/doc-1.part")),
    grant: vi.fn(async () =>
      ok({
        ok: true,
        code: "OK",
        storage_path: "user-1/reg-1/final.jpg",
        content_type: "image/jpeg",
        reviewer_name: "Vérificateur Exemple",
        registration_id: "reg-1",
        doc_type: "identity" as const,
      }),
    ),
    linkRefused: vi.fn(async () => ok(null)),
    review: vi.fn(async () => ok({})),
    dueForDeletion: vi.fn(async () => ok([])),
    markDeleted: vi.fn(async (ids: string[]) => ok(ids.length)),
    recordPurge: vi.fn(async () => ok(1)),
    housekeeping: vi.fn(async () => ok(0)),
    ...overrides,
  };
}
