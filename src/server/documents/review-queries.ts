import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { DOCUMENT_TYPES } from "@/features/documents/constants";
import type { QueueRow, ReviewFile } from "@/features/documents/review-types";
import { log } from "@/lib/log";
import type { Database } from "@/lib/supabase/database.types";

const documentSchema = z.object({
  id: z.uuid(),
  type: z.enum(DOCUMENT_TYPES),
  status: z.enum(["pending", "approved", "rejected"]),
  uploaded_at: z.string(),
  content_type: z.enum(["image/jpeg", "application/pdf"]).nullable(),
  rejection_code: z.string().nullable(),
  rejection_comment: z.string().nullable(),
});

const fileSchema = z.object({
  registration_id: z.uuid(),
  status: z.string(),
  participant: z.object({
    first_name: z.string(),
    last_name: z.string(),
    birth_date: z.string(),
    is_minor: z.boolean(),
    age_at_reference: z.number(),
  }),
  category: z.object({ label: z.string(), age_min: z.number(), age_max: z.number().nullable() }),
  age_rule: z.object({ reference_date: z.string(), calculation: z.enum(["completed_years", "birth_year"]) }),
  guardian: z.object({ name: z.string(), relationship: z.string(), status: z.string() }).nullable(),
  required_types: z.array(z.enum(DOCUMENT_TYPES)),
  documents: z.array(documentSchema),
  refusals: z.number(),
  escalated: z.boolean(),
});

/** The files waiting for a decision that this person may decide (verifiers below three refusals, managers from three). */
export async function loadReviewQueue(supabase: SupabaseClient<Database>, eventId: string): Promise<QueueRow[]> {
  const { data, error } = await supabase.rpc("document_review_queue", { p_event_id: eventId });
  if (error) {
    // A caller without the role gets "forbidden", never an empty list: the page turns it into a 404.
    if (error.message === "forbidden") throw error;
    log.error("document_queue_failed", { reason: error.code ?? "unknown" });
    return [];
  }
  return (data ?? []).map((row) => ({
    registrationId: row.registration_id,
    participantName: row.participant_name,
    categoryLabel: row.category_label,
    isMinor: row.is_minor,
    ageAtReference: row.age_at_reference,
    pendingCount: row.pending_count,
    refusals: row.refusals,
    waitingSince: row.waiting_since,
  }));
}

/** One file, or null when it does not exist or this person may not decide it (the same answer for both: T05, T14). */
export async function loadReviewFile(
  supabase: SupabaseClient<Database>,
  registrationId: string,
): Promise<ReviewFile | null> {
  const { data, error } = await supabase.rpc("document_review_file", { p_registration_id: registrationId });
  if (error || !data) {
    if (error && error.message !== "forbidden") log.error("document_file_failed", { reason: error.code ?? "unknown" });
    return null;
  }
  const parsed = fileSchema.safeParse(data);
  if (!parsed.success) {
    log.error("document_file_shape", { issues: parsed.error.issues.length });
    return null;
  }
  const f = parsed.data;
  return {
    registrationId: f.registration_id,
    status: f.status,
    participant: {
      firstName: f.participant.first_name,
      lastName: f.participant.last_name,
      birthDate: f.participant.birth_date,
      isMinor: f.participant.is_minor,
      ageAtReference: f.participant.age_at_reference,
    },
    category: { label: f.category.label, ageMin: f.category.age_min, ageMax: f.category.age_max },
    ageRule: { referenceDate: f.age_rule.reference_date, calculation: f.age_rule.calculation },
    guardian: f.guardian,
    requiredTypes: f.required_types,
    documents: f.documents.map((d) => ({
      id: d.id,
      type: d.type,
      status: d.status,
      uploadedAt: d.uploaded_at,
      contentType: d.content_type,
      rejectionCode: d.rejection_code,
      rejectionComment: d.rejection_comment,
    })),
    refusals: f.refusals,
    escalated: f.escalated,
  };
}
