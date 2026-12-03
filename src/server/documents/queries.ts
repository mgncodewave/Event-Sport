import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentType } from "@/features/documents/constants";
import type { Database } from "@/lib/supabase/database.types";

export interface DocumentSlot {
  type: DocumentType;
  documentId: string | null;
  status: "pending" | "approved" | "rejected" | null;
  rejectionCode: string | null;
  rejectionComment: string | null;
  uploadedAt: string | null;
}

/** The asked papers of one file with the state of the latest deposit of each. Never the file, never a path. */
export async function loadDocumentSlots(
  supabase: SupabaseClient<Database>,
  registrationId: string,
): Promise<DocumentSlot[]> {
  const { data } = await supabase.rpc("registration_documents", { p_registration_id: registrationId });
  return (data ?? []).map((row) => ({
    type: row.type,
    documentId: row.document_id,
    status: row.status === "uploading" ? null : row.status,
    rejectionCode: row.rejection_code,
    rejectionComment: row.rejection_comment,
    uploadedAt: row.uploaded_at,
  }));
}
