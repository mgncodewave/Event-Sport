import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { sec_documents } from "@/messages/sections/documents";
import type { DbError } from "./db";
import type { RefusalReason } from "./refusal";

const messages = { documents: sec_documents } as const;

const t = messages.documents;
type ErrorKey = keyof typeof t.errors;

/** What a database refusal means for the person: a sentence in their language, never the raw message. */
export function documentDbError(error: DbError, where: string): AppError {
  const message = error.message;
  if (message === "not_found") return new AppError("INTROUVABLE", { message: t.errors.not_found });
  if (message === "forbidden" || error.code === "42501") return new AppError("INTERDIT");
  if (message === "not_authenticated") return new AppError("NON_AUTHENTIFIE");
  if (message === "rate_limited") return new AppError("TROP_DE_REQUETES", { message: t.errors.rate_limited });
  if (message in t.errors && message !== "generic" && message !== "not_found") {
    return new AppError("VALIDATION", { message: t.errors[message as ErrorKey], fields: { document: message } });
  }
  // The code only: the message of an unknown error could carry a value.
  log.error("document_db_failed", { where, reason: error.code ?? "unknown" });
  return new AppError("ERREUR_INTERNE");
}

export function refusalError(reason: RefusalReason): AppError {
  return new AppError("VALIDATION", { message: t.refusals[reason], fields: { document: reason } });
}
