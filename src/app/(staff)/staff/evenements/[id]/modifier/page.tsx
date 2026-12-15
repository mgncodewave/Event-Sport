import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { EventStatusBadge } from "@/features/events/event-badges";
import { toCategoriesValues, toInfoValues, toRulesValues } from "@/features/events/payloads";
import { EventWizard } from "@/features/events/wizard";
import { loadEvent } from "@/server/events/queries";
import { guardStaffPage, MANAGE_ROLES } from "@/server/events/page-guard";
import { sec_events } from "@/messages/sections/events";

const messages = { events: sec_events } as const;

const t = messages.events;
export const metadata: Metadata = { title: t.wizard.title, robots: { index: false } };
export const instant = false;

/** S20: create or edit an event in 3 steps (draft saved automatically, live preview). */
export default async function EditEventPage({ params, searchParams }: PageProps<"/staff/evenements/[id]/modifier">) {
  const { id } = await params;
  const query = await searchParams;
  const context = await guardStaffPage(MANAGE_ROLES, { eventId: id });
  const detail = await loadEvent(context.supabase, id);
  if (!detail) notFound();
  if (detail.event.status === "cancelled") redirect(`/staff/evenements/${id}`);

  const step = query.etape === "2" ? 2 : query.etape === "3" ? 3 : 1;
  return (
    <StaffShell
      title={detail.event.name}
      lead={t.wizard.title}
      back={{ href: `/staff/evenements/${id}`, label: detail.event.name }}
      badges={<EventStatusBadge status={detail.event.status} />}
    >
      <EventWizard
        eventId={id}
        status={detail.event.status}
        registration={detail.registration}
        initialStep={step}
        initial={{
          info: toInfoValues(detail.event, detail.sessions),
          categories: toCategoriesValues(detail.event, detail.categories, detail.documents),
          rules: toRulesValues(detail.rules?.body ?? null),
          rulesVersion: detail.rules?.version ?? null,
        }}
      />
    </StaffShell>
  );
}
