"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { requireUser } from "@/server/auth/guards";
import { documentLinkKey } from "@/server/documents/context";
import { signViewLink } from "@/server/documents/view-link";
import { sec_documents } from "@/messages/sections/documents";
import { decisionSchema } from "./schemas";
import { z } from "zod";

const messages = { documents: sec_documents } as const;

const t = messages.documents.review.decide;

export type DecisionResult =
  { ok: true; registrationStatus: string; refusals: number; escalated: boolean } | { ok: false; message: string };

type PgError = { code?: string; message?: string };

/** A database refusal as a sentence for the verifier. Codes are logged, never values. */
function sentenceFor(error: PgError): string {
  const message = error.message ?? "";
  if (message === "forbidden" || error.code === "42501") return t.notYours;
  if (message === "not_authenticated") return t.sessionLost;
  if (message === "not_found") return messages.documents.review.doc.gone;
  if (message === "not_reviewable") return t.alreadyDecided;
  if (message === "reason_required") return t.reasonRequired;
  log.error("document_decision_failed", { reason: error.code ?? "unknown" });
  return t.failed;
}

/**
 * One decision on one deposit. The database decides who may (role for THIS event below three refusals, manager from
 * three, second factor), writes the log and moves the file along; this only carries the answer back.
 */
export async function decideDocument(input: unknown): Promise<DecisionResult> {
  let context;
  try {
    context = await requireUser();
  } catch (error) {
    if (error instanceof AppError) return { ok: false, message: t.sessionLost };
    throw error;
  }
  const parsed = decisionSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      message: parsed.error.issues.some((i) => i.message === "reason_required") ? t.reasonRequired : t.failed,
    };
  const { documentId, decision, reasonCode, comment, confirmGuardian } = parsed.data;
  const device = (await headers()).get("user-agent")?.slice(0, 200) ?? null;

  const { data, error } = await context.supabase.rpc("review_document", {
    p_document_id: documentId,
    p_decision: decision,
    p_reason_code: decision === "reject" ? reasonCode : null,
    p_comment: decision === "reject" ? (comment ?? null) : null,
    p_confirm_guardian: decision === "approve" ? Boolean(confirmGuardian) : false,
    p_device: device,
  });
  if (error) return { ok: false, message: sentenceFor(error) };
  const answer = (data ?? {}) as { registration_status?: string; refusals?: number; escalated?: boolean };

  // The queue and the files change with every decision; the parent's pages read fresh on every request.
  revalidatePath("/staff/evenements/[id]/documents", "layout");
  return {
    ok: true,
    registrationStatus: answer.registration_status ?? "",
    refusals: answer.refusals ?? 0,
    escalated: Boolean(answer.escalated),
  };
}

/**
 * A fresh 5-minute link for one document, asked at the moment it is shown. The link only makes the address
 * unguessable: the role, the second factor and the hourly quota are checked again when the document is opened.
 */
export async function requestViewLink(documentId: string): Promise<{ ok: true; href: string } | { ok: false }> {
  if (!z.uuid().safeParse(documentId).success) return { ok: false };
  let context;
  try {
    context = await requireUser();
  } catch {
    return { ok: false };
  }
  const token = signViewLink(documentLinkKey(), documentId, context.userId, Math.floor(Date.now() / 1000));
  return { ok: true, href: `/api/documents/${documentId}/view?t=${token}` };
}
