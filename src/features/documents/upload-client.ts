import type { ApiResult } from "@/lib/api/client";
import type { DocumentMime, DocumentType } from "./constants";
import { DOCUMENT_MAX_BYTES, DOCUMENT_MIME_TYPES } from "./constants";

export type UploadState =
  | { step: "preparing" }
  | { step: "sending"; attempt: number }
  | { step: "offline" }
  | { step: "checking" }
  | { step: "done" }
  | { step: "error"; message: string; retryable: boolean };

export interface UploadClientDeps {
  compress(file: File): Promise<Blob>;
  post<T>(path: string, body: unknown): Promise<ApiResult<T>>;
  /** Sends the bytes to the upload-only address. `conflict`: the object is already there (an earlier try went through). */
  put(input: { path: string; token: string; blob: Blob }): Promise<{ ok: true } | { ok: false; conflict?: boolean }>;
  online(): boolean;
  waitOnline(): Promise<void>;
  sleep(ms: number): Promise<void>;
  messages: { gaveUp: string; generic: string; tooLarge: string; format: string };
}

export const MAX_ATTEMPTS = 4;
const BACKOFF_MS = [1000, 2500, 6000];

/** What the browser says the file is, with the extension as a fallback (some phones give no type). The server never relies on it. */
export function claimedType(file: Blob & { name?: string }): DocumentMime {
  if ((DOCUMENT_MIME_TYPES as readonly string[]).includes(file.type)) return file.type as DocumentMime;
  const name = (file.name ?? "").toLowerCase();
  if (name.endsWith(".pdf")) return "application/pdf";
  if (name.endsWith(".png")) return "image/png";
  if (name.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

/**
 * One deposit from the phone: shrink, ask for an upload address, send (again if the network drops, and wait for it
 * to come back), then let the server check what arrived. Nothing is written to the device: a closed page forgets the
 * file, which is what we want for an identity paper. Returns whether the document was received.
 */
export async function runUpload(
  deps: UploadClientDeps,
  input: { registrationId: string; type: DocumentType; file: File },
  report: (state: UploadState) => void,
): Promise<boolean> {
  const fail = (message: string, retryable = false) => {
    report({ step: "error", message, retryable });
    return false;
  };

  report({ step: "preparing" });
  const blob = await deps.compress(input.file);
  if (blob.size > DOCUMENT_MAX_BYTES) return fail(deps.messages.tooLarge);

  // Calls to our own API: a network error is waited out, anything the server says is final.
  const callApi = async <T>(path: string, body: unknown): Promise<ApiResult<T> | null> => {
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (!deps.online()) {
        report({ step: "offline" });
        await deps.waitOnline();
      }
      const result = await deps.post<T>(path, body);
      if (result.ok || !result.offline) return result;
      if (attempt < MAX_ATTEMPTS) await deps.sleep(BACKOFF_MS[attempt - 1] ?? 6000);
    }
    return null;
  };

  report({ step: "sending", attempt: 1 });
  const started = await callApi<{ documentId: string; path: string; token: string }>("/api/documents/upload-url", {
    registrationId: input.registrationId,
    type: input.type,
    contentType: claimedType(blob.type ? blob : input.file),
    size: blob.size,
  });
  if (!started) return fail(deps.messages.gaveUp, true);
  if (!started.ok) return fail(started.error.message || deps.messages.generic);

  let sent = false;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS && !sent; attempt++) {
    if (!deps.online()) {
      report({ step: "offline" });
      await deps.waitOnline();
    }
    report({ step: "sending", attempt });
    const result = await deps.put({ path: started.data.path, token: started.data.token, blob });
    if (result.ok || result.conflict) sent = true;
    else if (attempt < MAX_ATTEMPTS) await deps.sleep(BACKOFF_MS[attempt - 1] ?? 6000);
  }
  if (!sent) return fail(deps.messages.gaveUp, true);

  report({ step: "checking" });
  const finalized = await callApi<{ state: string }>("/api/documents/finalize", {
    documentId: started.data.documentId,
  });
  if (!finalized) return fail(deps.messages.gaveUp, true);
  if (!finalized.ok) {
    // "Did not arrive" can be tried again; a refusal of the file itself needs another file.
    return fail(
      finalized.error.message || deps.messages.generic,
      finalized.error.fields?.document === "incomplete_upload",
    );
  }
  report({ step: "done" });
  return true;
}
