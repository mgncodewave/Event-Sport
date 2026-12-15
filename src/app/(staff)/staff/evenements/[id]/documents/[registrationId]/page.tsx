import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { StaffShell } from "@/components/app/staff-shell";
import { ReviewWorkspace } from "@/features/documents/review-workspace";
import { loadReviewFile, loadReviewQueue } from "@/server/documents/review-queries";
import { guardStaffPage } from "@/server/events/page-guard";
import { sec_documents } from "@/messages/sections/documents";

const messages = { documents: sec_documents } as const;

const t = messages.documents.review;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

const REVIEW_ROLES = ["document_verifier", "event_manager"] as const;

/** S14 Dossier à vérifier: the papers next to what was declared, the checks, the decision. */
export default async function DocumentFilePage({
  params,
}: PageProps<"/staff/evenements/[id]/documents/[registrationId]">) {
  const { id, registrationId } = await params;
  if (!z.uuid().safeParse(registrationId).success) notFound();
  const context = await guardStaffPage(REVIEW_ROLES, { eventId: id });

  // The database answers "forbidden" for a file this person may not decide: a missing file looks the same (T05, T14).
  const file = await loadReviewFile(context.supabase, registrationId);
  if (!file) notFound();

  const queue = await loadReviewQueue(context.supabase, id).catch(() => []);
  const next = queue.find((row) => row.registrationId !== registrationId) ?? null;
  const name = `${file.participant.firstName} ${file.participant.lastName}`;

  return (
    <StaffShell
      title={t.fileTitle(name)}
      lead={file.category.label}
      back={{ href: `/staff/evenements/${id}/documents`, label: t.backToQueue }}
    >
      <ReviewWorkspace
        file={file}
        queueHref={`/staff/evenements/${id}/documents`}
        nextHref={next ? `/staff/evenements/${id}/documents/${next.registrationId}` : null}
      />
    </StaffShell>
  );
}
