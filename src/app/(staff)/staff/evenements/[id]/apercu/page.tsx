import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { EventPreview, previewFromRows } from "@/features/events/preview";
import { loadEvent } from "@/server/events/queries";
import { canManageEvent, guardStaffPage, READ_ROLES } from "@/server/events/page-guard";
import { messages } from "@/messages/fr";

const t = messages.events;
export const metadata: Metadata = { title: t.preview.title, robots: { index: false } };
export const instant = false;

/** Preview of the public page from the saved data, before publication. */
export default async function EventPreviewPage({ params }: PageProps<"/staff/evenements/[id]/apercu">) {
  const { id } = await params;
  const context = await guardStaffPage(READ_ROLES, { eventId: id });
  const detail = await loadEvent(context.supabase, id);
  if (!detail) notFound();

  return (
    <StaffShell
      title={t.preview.title}
      lead={t.preview.lead}
      back={{ href: `/staff/evenements/${id}`, label: detail.event.name }}
      actions={
        canManageEvent(context, id) && detail.event.status !== "cancelled" ? (
          <Button asChild variant="secondary">
            <Link href={`/staff/evenements/${id}/modifier`}>{t.detail.edit}</Link>
          </Button>
        ) : undefined
      }
    >
      <div className="max-w-2xl">
        <EventPreview
          model={previewFromRows({
            event: detail.event,
            sessions: detail.sessions,
            categories: detail.categories,
            documents: detail.documents,
            rules: detail.rules,
            status: detail.event.status,
            registration: detail.registration,
          })}
        />
      </div>
    </StaffShell>
  );
}
