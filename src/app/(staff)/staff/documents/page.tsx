import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/layout";
import { EventStatusBadge } from "@/features/events/event-badges";
import { listEvents, type EventListItem } from "@/server/events/queries";
import { guardStaffPage } from "@/server/events/page-guard";
import { sec_documents } from "@/messages/sections/documents";
import { sec_staff } from "@/messages/sections/staff";

const messages = { documents: sec_documents, staff: sec_staff } as const;

const t = messages.documents.review.events;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** Entry of "Documents" in the menu: the review queue belongs to one event, so pick it (or go straight to the only one). */
export default async function DocumentEventsPage() {
  const context = await guardStaffPage(["document_verifier", "event_manager"]);
  const events = (await listEvents(context.supabase)).filter(
    (event) => event.status !== "draft" && event.status !== "cancelled",
  );
  if (events.length === 1) redirect(`/staff/evenements/${events[0].id}/documents`);

  const columns: Column<EventListItem>[] = [
    { key: "event", header: t.columns.event, cell: (event) => <span className="font-bold">{event.name}</span> },
    { key: "status", header: t.columns.status, cell: (event) => <EventStatusBadge status={event.status} /> },
    {
      key: "open",
      header: t.columns.action,
      cell: (event) => (
        <Button asChild size="sm" variant="secondary">
          <Link href={`/staff/evenements/${event.id}/documents`} aria-label={t.openFor(event.name)}>
            {t.open}
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <StaffShell title={t.title} lead={t.lead} back={{ href: "/staff", label: messages.staff.homeTitle }}>
      {events.length === 0 ? (
        <EmptyState title={t.empty} />
      ) : (
        <DataTable caption={t.caption} columns={columns} rows={events} rowKey={(event) => event.id} />
      )}
    </StaffShell>
  );
}
