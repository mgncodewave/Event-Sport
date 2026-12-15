import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { Input, NativeSelect } from "@/components/ui/form-field";
import { EmptyState } from "@/components/ui/layout";
import { EventTicket } from "@/features/events/event-ticket";
import { eventStatuses, type EventStatus } from "@/features/events/status";
import { formatDay, isCalendarDate, librevilleDay } from "@/lib/dates";
import { listEvents, type EventListItem } from "@/server/events/queries";
import { canCreateEvents, guardStaffPage, READ_ROLES } from "@/server/events/page-guard";
import { sec_events } from "@/messages/sections/events";
import { sec_staff } from "@/messages/sections/staff";

const messages = { events: sec_events, staff: sec_staff } as const;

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
      <form
        method="get"
        aria-label={t.list.filtersLabel}
        className="grid gap-4 rounded-card border border-line bg-surface p-4 shadow-soft-sm sm:grid-cols-2 md:p-5 lg:flex lg:flex-wrap lg:items-end"
      >
        <div className="flex flex-col gap-1.5 lg:min-w-56">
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
        <Button type="submit" variant="secondary" className="self-end">
          {t.list.apply}
        </Button>
        {filtered && (
          <Button asChild variant="ghost" className="self-end">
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
        <div className="@container">
          <ul aria-label={t.list.caption} className="grid grid-cols-1 gap-4 @3xl:grid-cols-2 @6xl:grid-cols-3">
            {events.map((e) => (
              <EventTicket key={e.id} event={{ ...e, datesLabel: datesLabel(e) }} />
            ))}
          </ul>
        </div>
      )}
    </StaffShell>
  );
}
