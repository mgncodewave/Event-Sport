import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Input, NativeSelect } from "@/components/ui/form-field";
import { EmptyState } from "@/components/ui/layout";
import { EventStatusBadge, RegistrationBadge } from "@/features/events/event-badges";
import { eventStatuses, type EventStatus } from "@/features/events/status";
import { formatDay, isCalendarDate, librevilleDay } from "@/lib/dates";
import { listEvents, type EventListItem } from "@/server/events/queries";
import { canCreateEvents, guardStaffPage, READ_ROLES } from "@/server/events/page-guard";
import { messages } from "@/messages/fr";

const t = messages.events;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

function datesLabel(item: EventListItem): string {
  if (!item.firstStart || !item.lastEnd) return t.list.datesToEnter;
  const first = new Date(item.firstStart);
  const last = new Date(item.lastEnd);
  return librevilleDay(first) === librevilleDay(last) ? formatDay(first) : `${formatDay(first)} → ${formatDay(last)}`;
}

const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

/** Back-office list of events with status and date filters (M03-12). */
export default async function EventsPage({ searchParams }: PageProps<"/staff/evenements">) {
  const context = await guardStaffPage(READ_ROLES);
  const params = await searchParams;
  const status = eventStatuses.find((s) => s === one(params.statut)) as EventStatus | undefined;
  const from = one(params.du) && isCalendarDate(one(params.du)!) ? one(params.du) : undefined;
  const to = one(params.au) && isCalendarDate(one(params.au)!) ? one(params.au) : undefined;
  const filtered = Boolean(status || from || to);

  const events = await listEvents(context.supabase, { status, from, to });
  const columns: Column<EventListItem>[] = [
    {
      key: "name",
      header: t.list.columns.name,
      cell: (e) => (
        <Link href={`/staff/evenements/${e.id}`} className="font-bold text-royal underline">
          {e.name}
        </Link>
      ),
    },
    { key: "status", header: t.list.columns.status, cell: (e) => <EventStatusBadge status={e.status} /> },
    { key: "dates", header: t.list.columns.dates, cell: (e) => datesLabel(e) },
    {
      key: "registration",
      header: t.list.columns.registration,
      cell: (e) => <RegistrationBadge state={e.registration} />,
    },
  ];

  return (
    <StaffShell
      title={t.title}
      lead={t.lead}
      back={{ href: "/staff", label: messages.staff.homeTitle }}
      actions={
        canCreateEvents(context) ? (
          <Button asChild>
            <Link href="/staff/evenements/nouveau">
              <Plus aria-hidden className="size-4" />
              {t.list.create}
            </Link>
          </Button>
        ) : undefined
      }
    >
      <form method="get" aria-label={t.list.filtersLabel} className="flex flex-wrap items-end gap-4">
        <div className="flex min-w-48 flex-col gap-1.5">
          <label htmlFor="filter-status" className="font-medium">
            {t.list.status}
          </label>
          <NativeSelect
            id="filter-status"
            name="statut"
            defaultValue={status ?? ""}
            options={[
              { value: "", label: t.list.allStatuses },
              ...eventStatuses.map((value) => ({ value, label: t.status[value] })),
            ]}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-from" className="font-medium">
            {t.list.from}
          </label>
          <Input id="filter-from" name="du" type="date" defaultValue={from ?? ""} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="filter-to" className="font-medium">
            {t.list.to}
          </label>
          <Input id="filter-to" name="au" type="date" defaultValue={to ?? ""} />
        </div>
        <Button type="submit" variant="secondary">
          {t.list.apply}
        </Button>
        {filtered && (
          <Button asChild variant="ghost">
            <Link href="/staff/evenements">{t.list.reset}</Link>
          </Button>
        )}
      </form>

      {events.length === 0 ? (
        <EmptyState
          title={filtered ? t.list.emptyFiltered : t.list.emptyTitle}
          description={filtered ? undefined : t.list.emptyDescription}
          action={
            !filtered && canCreateEvents(context) ? (
              <Button asChild>
                <Link href="/staff/evenements/nouveau">{t.list.create}</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <DataTable caption={t.list.caption} columns={columns} rows={events} rowKey={(e) => e.id} />
      )}
    </StaffShell>
  );
}
