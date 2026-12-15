import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/layout";
import { EventStatusBadge, RegistrationBadge } from "@/features/events/event-badges";
import { EventPreview, previewFromRows } from "@/features/events/preview";
import { loadEvent } from "@/server/events/queries";
import { canManageEvent, guardStaffPage, READ_ROLES } from "@/server/events/page-guard";
import { sec_events } from "@/messages/sections/events";

const messages = { events: sec_events } as const;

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
      <div className="@container">
        <div className="grid grid-cols-1 gap-(--space-stack) @[56rem]:grid-cols-[minmax(0,38rem)_minmax(15rem,1fr)] @[56rem]:items-start">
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
          <Card className="@[56rem]:sticky @[56rem]:top-5">
            <h2 className="h-sub mb-4">{t.preview.side.title}</h2>
            <dl className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <dt className="text-sm text-muted">{t.preview.side.status}</dt>
                <dd>
                  <EventStatusBadge status={detail.event.status} />
                </dd>
              </div>
              {detail.event.status !== "draft" && (
                <div className="flex flex-col gap-1.5">
                  <dt className="text-sm text-muted">{t.preview.side.registration}</dt>
                  <dd>
                    <RegistrationBadge state={detail.registration} />
                  </dd>
                </div>
              )}
              <div className="flex flex-col gap-0.5">
                <dt className="text-sm text-muted">{t.preview.side.link}</dt>
                <dd className="font-mono font-medium break-all">/e/{detail.event.slug}</dd>
              </div>
            </dl>
            <p className="mt-4 text-sm text-muted">
              {detail.event.status === "public" ? t.preview.side.liveNote : t.preview.side.draftNote}
            </p>
          </Card>
        </div>
      </div>
    </StaffShell>
  );
}
