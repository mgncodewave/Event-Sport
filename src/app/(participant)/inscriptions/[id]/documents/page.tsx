import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { PageShell } from "@/components/app/page-shell";
import { Card } from "@/components/ui/layout";
import { StatusBadge } from "@/components/ui/status-badge";
import { DocumentSlot } from "@/features/documents/upload-slot";
import { getAuthContext } from "@/server/auth/guards";
import { loadDocumentSlots } from "@/server/documents/queries";
import { loadRegistration } from "@/server/registrations/queries";
import { sec_documents } from "@/messages/sections/documents";

const messages = { documents: sec_documents } as const;

const t = messages.documents;

export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** From the moment a place is held; before that there is nothing to deposit for, after cancellation nothing to ask. */
const OPEN = ["pending_payment", "reserved_cash", "paid", "documents_review", "rejected", "validated"] as const;

/** S11 Dépôt des documents: one card per asked paper, photo or file, with the state of each deposit. */
export default async function DocumentsPage({ params }: PageProps<"/inscriptions/[id]/documents">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const context = await getAuthContext();
  if (!context) redirect(`/connexion?suite=${encodeURIComponent(`/inscriptions/${id}/documents`)}`);

  const file = await loadRegistration(context.supabase, id);
  if (!file) notFound(); // not found and not yours look the same (T05)
  if (!(OPEN as readonly string[]).includes(file.effectiveStatus)) redirect(`/inscriptions/${id}`);

  const slots = await loadDocumentSlots(context.supabase, id);
  const approved = slots.filter((slot) => slot.status === "approved").length;
  const waitingForPayment = file.effectiveStatus === "pending_payment" || file.effectiveStatus === "reserved_cash";

  return (
    <PageShell
      title={t.title}
      lead={t.lead}
      back={{ href: `/inscriptions/${id}`, label: t.back }}
      badges={<StatusBadge status={file.effectiveStatus} />}
      width="page"
    >
      <p className="text-muted">
        {t.forPerson(`${file.participant.firstName} ${file.participant.lastName}`)} · {file.event.name}
      </p>

      {waitingForPayment && (
        <Card className="flex flex-col gap-1 border-warning/40 bg-warning-bg">
          <h2 className="h-sub">{t.waiting.title}</h2>
          <p>{t.waiting.body}</p>
        </Card>
      )}

      {slots.length === 0 ? (
        <Card>
          <p>{t.noneRequired}</p>
        </Card>
      ) : (
        <>
          {approved === slots.length && (
            <p role="status" className="font-bold text-green-ink">
              {t.allDone}
            </p>
          )}
          <ul className="flex flex-col gap-(--space-stack)" aria-label={t.title}>
            {slots.map((slot) => (
              <li key={slot.type}>
                <DocumentSlot
                  registrationId={id}
                  slot={{
                    type: slot.type,
                    status: slot.status,
                    rejectionCode: slot.rejectionCode,
                    rejectionComment: slot.rejectionComment,
                  }}
                />
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">{t.sizeNote}</p>
          <p className="text-sm text-muted">{t.privacyNote}</p>
        </>
      )}
    </PageShell>
  );
}
