import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentType } from "@/features/documents/constants";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { Database, Json } from "@/lib/supabase/database.types";

export type DbError = { code?: string; message: string };
export type DbResult<T> = { data: T | null; error: DbError | null };

type Client = SupabaseClient<Database>;
type RegistrationStatus = Database["public"]["Enums"]["registration_status"];

/**
 * The database calls of the module, behind small functions so that the flows can be tested with a fake. The "user"
 * ones run as the signed-in account (the database checks who they are); the "admin" ones use the service key and are
 * only called after the server has done its own checks.
 */
export interface DocumentsDb {
  startUpload(input: {
    registrationId: string;
    type: DocumentType;
    contentType: string;
    size: number;
  }): Promise<DbResult<{ document_id: string; upload_path: string }>>;
  uploadInfo(
    documentId: string,
  ): Promise<
    DbResult<{ registration_id: string; type: DocumentType; status: string; storage_path: string | null } | null>
  >;
  finalize(input: {
    documentId: string;
    actorId: string;
    path: string;
    contentType: string;
    size: number;
  }): Promise<DbResult<RegistrationStatus>>;
  discard(input: { documentId: string; actorId: string }): Promise<DbResult<string | null>>;
  grant(
    documentId: string,
    device: string | null,
  ): Promise<
    DbResult<{
      ok: boolean;
      code: string;
      storage_path: string | null;
      content_type: string | null;
      reviewer_name: string | null;
      registration_id: string | null;
      doc_type: DocumentType | null;
    }>
  >;
  linkRefused(input: {
    documentId: string;
    actorId: string;
    reason: "link_expired" | "link_invalid" | "link_mismatch";
  }): Promise<DbResult<null>>;
  review(input: {
    documentId: string;
    decision: "approve" | "reject";
    reasonCode: string | null;
    comment: string | null;
    confirmGuardian: boolean;
    device: string | null;
  }): Promise<DbResult<Json>>;
  dueForDeletion(limit: number): Promise<DbResult<{ id: string; storage_path: string | null; delete_after: string }[]>>;
  markDeleted(ids: string[]): Promise<DbResult<number>>;
  recordPurge(input: {
    due: number;
    deleted: number;
    failed: number;
    oldestDue: string | null;
  }): Promise<DbResult<number>>;
  housekeeping(): Promise<DbResult<number>>;
}

const one = <T>(result: { data: T[] | null; error: DbError | null }): DbResult<T> => ({
  data: result.data?.[0] ?? null,
  error: result.error,
});

export function documentsDb(user: Client, admin: Client = createSupabaseAdminClient()): DocumentsDb {
  return {
    async startUpload(input) {
      return one(
        await user.rpc("start_document_upload", {
          p_registration_id: input.registrationId,
          p_type: input.type,
          p_claimed_content_type: input.contentType,
          p_claimed_size_bytes: input.size,
        }),
      );
    },
    async uploadInfo(documentId) {
      const result = await user.rpc("document_upload_info", { p_document_id: documentId });
      return { data: result.data?.[0] ?? null, error: result.error };
    },
    async finalize(input) {
      return admin.rpc("finalize_document_upload", {
        p_document_id: input.documentId,
        p_actor_id: input.actorId,
        p_final_path: input.path,
        p_content_type: input.contentType,
        p_size_bytes: input.size,
      });
    },
    async discard(input) {
      return admin.rpc("discard_document_upload", { p_document_id: input.documentId, p_actor_id: input.actorId });
    },
    async grant(documentId, device) {
      return one(await user.rpc("document_view_grant", { p_document_id: documentId, p_device: device }));
    },
    async linkRefused(input) {
      const result = await admin.rpc("log_document_link_refused", {
        p_document_id: input.documentId,
        p_actor_id: input.actorId,
        p_reason: input.reason,
      });
      return { data: null, error: result.error };
    },
    async review(input) {
      return user.rpc("review_document", {
        p_document_id: input.documentId,
        p_decision: input.decision,
        p_reason_code: input.reasonCode,
        p_comment: input.comment,
        p_confirm_guardian: input.confirmGuardian,
        p_device: input.device,
      });
    },
    async dueForDeletion(limit) {
      return admin.rpc("documents_due_for_deletion", { p_limit: limit });
    },
    async markDeleted(ids) {
      return admin.rpc("mark_documents_deleted", { p_ids: ids });
    },
    async recordPurge(input) {
      return admin.rpc("record_documents_purge", {
        p_due: input.due,
        p_deleted: input.deleted,
        p_failed: input.failed,
        p_oldest_due: input.oldestDue,
      });
    },
    async housekeeping() {
      return admin.rpc("documents_housekeeping");
    },
  };
}
