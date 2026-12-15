import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { sec_documents } from "@/messages/sections/documents";
import type { DocumentsDb } from "./db";
import { documentDbError } from "./errors";
import type { DocumentStorage } from "./storage";
import { watermarkImage, watermarkPdf, watermarkText } from "./watermark";

const messages = { documents: sec_documents } as const;

const t = messages.documents.review.doc;

export interface ReviewDeps {
  db: DocumentsDb;
  storage: DocumentStorage;
  now?: () => Date;
}

/**
 * Opens one document for a verifier. The database decides first (role for THIS event, second factor, hourly quota,
 * and it writes the log entry, also for a refusal: T14); only then are the bytes read with the service key, marked
 * with the reviewer's name and the time, and returned. Nothing of this is stored, and the caller sends it `no-store`.
 */
export async function openDocument(
  deps: ReviewDeps,
  input: { documentId: string; device: string | null },
): Promise<{ bytes: Uint8Array; contentType: "image/jpeg" | "application/pdf" }> {
  const granted = await deps.db.grant(input.documentId, input.device);
  if (granted.error || !granted.data) throw documentDbError(granted.error ?? { message: "no_row" }, "grant");
  const grant = granted.data;
  if (!grant.ok) {
    if (grant.code === "FORBIDDEN") throw new AppError("INTERDIT", { message: t.denied });
    if (grant.code === "QUOTA") throw new AppError("TROP_DE_REQUETES", { message: t.quota });
    throw new AppError("INTROUVABLE", { message: t.gone });
  }
  const stored = grant.storage_path ? await deps.storage.download(grant.storage_path) : null;
  if (!stored) {
    log.error("document_object_missing", {});
    throw new AppError("INTROUVABLE", { message: t.gone });
  }
  const text = watermarkText(grant.reviewer_name ?? "", (deps.now ?? (() => new Date()))());
  if (grant.content_type === "application/pdf") {
    return { bytes: await watermarkPdf(stored, text), contentType: "application/pdf" };
  }
  return { bytes: await watermarkImage(stored, text), contentType: "image/jpeg" };
}
