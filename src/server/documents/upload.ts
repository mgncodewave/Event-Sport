import { randomUUID } from "node:crypto";
import type { DocumentType } from "@/features/documents/constants";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { sec_documents } from "@/messages/sections/documents";
import type { DocumentsDb } from "./db";
import { documentDbError, refusalError } from "./errors";
import { DocumentRefusal } from "./refusal";
import { sanitizeDocument } from "./sanitize";
import type { ScanProvider } from "./scan";
import type { DocumentStorage } from "./storage";

const messages = { documents: sec_documents } as const;

export interface UploadDeps {
  db: DocumentsDb;
  storage: DocumentStorage;
  scanner: ScanProvider;
  /** The signed-in account. The incoming file and the clean copy both live under its identifier. */
  userId: string;
  newId?: () => string;
}

/**
 * Step 1 of a deposit. The database checks the account, the file, the type, the limits and the hourly count, and
 * reserves an incoming path; we hand back an upload-only address for that path. The browser then sends the bytes
 * straight to the store, so the size of a deposit never goes through our servers' request limit.
 */
export async function startUpload(
  deps: UploadDeps,
  input: { registrationId: string; type: DocumentType; contentType: string; size: number },
): Promise<{ documentId: string; path: string; token: string }> {
  const started = await deps.db.startUpload(input);
  if (started.error || !started.data) throw documentDbError(started.error ?? { message: "no_row" }, "start");
  await deps.storage.ensureBucket();
  try {
    const signed = await deps.storage.signedUpload(started.data.upload_path);
    return { documentId: started.data.document_id, path: signed.path, token: signed.token };
  } catch (error) {
    // The reserved row would only wait to be purged: drop it now.
    await deps.db.discard({ documentId: started.data.document_id, actorId: deps.userId });
    throw error;
  }
}

export interface FinalizeResult {
  /** `done` also covers a call repeated after a lost answer. */
  state: "done";
  registrationStatus?: string;
}

/**
 * Step 2, after the browser reported the bytes are in. The server reads the incoming object itself and keeps only
 * what it wrote: a refused file leaves no row and no object, an accepted one is replaced by its clean copy under a
 * generated name (T13, SEC-10).
 */
export async function finalizeUpload(deps: UploadDeps, documentId: string): Promise<FinalizeResult> {
  const info = await deps.db.uploadInfo(documentId);
  if (info.error) throw documentDbError(info.error, "info");
  if (!info.data) throw new AppError("INTROUVABLE", { message: messages.documents.errors.not_found });
  if (info.data.status !== "uploading") return { state: "done" }; // a retry after a lost answer
  const incoming = info.data.storage_path;
  if (!incoming) throw new AppError("INTROUVABLE", { message: messages.documents.errors.not_found });

  const bytes = await deps.storage.download(incoming);
  if (!bytes) {
    throw new AppError("VALIDATION", {
      message: messages.documents.errors.incomplete_upload,
      fields: { document: "incomplete_upload" },
    });
  }

  let clean;
  try {
    clean = await sanitizeDocument(bytes, deps.scanner);
  } catch (error) {
    if (error instanceof DocumentRefusal) {
      log.warn("document_refused", { reason: error.reason });
      await deps.db.discard({ documentId, actorId: deps.userId });
      await deps.storage.remove([incoming]);
      throw refusalError(error.reason);
    }
    // A failure of ours (not of the file): the deposit stays, the person can try again.
    log.error("document_sanitize_failed", {});
    throw new AppError("ERREUR_INTERNE", { cause: error });
  }

  const finalPath = `${deps.userId}/${info.data.registration_id}/${(deps.newId ?? randomUUID)()}.${clean.extension}`;
  await deps.storage.upload(finalPath, clean.bytes, clean.contentType);
  const finalized = await deps.db.finalize({
    documentId,
    actorId: deps.userId,
    path: finalPath,
    contentType: clean.contentType,
    size: clean.bytes.length,
  });
  if (finalized.error) {
    await deps.storage.remove([finalPath]);
    throw documentDbError(finalized.error, "finalize");
  }
  await deps.storage.remove([incoming]); // best effort: the purge job removes what stays
  return { state: "done", registrationStatus: finalized.data ?? undefined };
}
