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
import { sec_payments } from "@/messages/sections/payments";
import { sec_staff } from "@/messages/sections/staff";

const messages = { payments: sec_payments, staff: sec_staff } as const;

const t = messages.payments.finance;
export const metadata: Metadata = { title: t.eventsTitle, robots: { index: false } };
export const instant = false;

/** Entry of "Finances" in the menu: the money belongs to one event, so pick it (or go straight to the only one). */
export default async function FinanceEventsPage() {
  const context = await guardStaffPage(["finance", "event_manager"]);
  const events = (await listEvents(context.supabase)).filter((event) => event.status !== "draft");
  if (events.length === 1) redirect(`/staff/evenements/${events[0].id}/paiements`);

  const columns: Column<EventListItem>[] = [
    { key: "event", header: t.eventColumn, cell: (event) => <span className="font-bold">{event.name}</span> },
    { key: "status", header: t.statusColumn, cell: (event) => <EventStatusBadge status={event.status} /> },
    {
      key: "open",
      header: t.actionColumn,
      cell: (event) => (
        <Button asChild size="sm" variant="secondary">
          <Link href={`/staff/evenements/${event.id}/paiements`} aria-label={t.openFor(event.name)}>
            {t.open}
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <StaffShell title={t.eventsTitle} lead={t.eventsLead} back={{ href: "/staff", label: messages.staff.homeTitle }}>
      <Button asChild variant="secondary" className="mb-4 self-start">
        <Link href="/staff/paiements/a-verifier">{messages.payments.manualStaff.title}</Link>
      </Button>
      {events.length === 0 ? (
        <EmptyState title={t.eventsEmpty} />
      ) : (
        <DataTable caption={t.eventsCaption} columns={columns} rows={events} rowKey={(event) => event.id} />
      )}
    </StaffShell>
  );
}
