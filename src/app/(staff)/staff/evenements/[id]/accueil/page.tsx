import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Card, EmptyState } from "@/components/ui/layout";
import { ResolveIncidentForm, RevokeDeviceButton, SupervisorPinForm } from "@/features/checkin/admin-forms";
import { formatDayTime } from "@/lib/dates";
import { loadOverview, type DeviceRow, type IncidentRow } from "@/server/checkin/overview";
import { loadEvent } from "@/server/events/queries";
import { guardStaffPage, MANAGE_ROLES } from "@/server/events/page-guard";
import { sec_checkinAdmin } from "@/messages/sections/checkinAdmin";

const messages = { checkinAdmin: sec_checkinAdmin } as const;

const t = messages.checkinAdmin;
export const metadata: Metadata = { title: t.metaTitle, robots: { index: false } };
export const instant = false;

/** Back-office of the door: phones, exceptions to review, supervisor code, attendance sheet (P09, SEC-20, RG-13, RG-24). */
export default async function CheckinAdminPage({ params }: PageProps<"/staff/evenements/[id]/accueil">) {
  const { id } = await params;
  const context = await guardStaffPage(MANAGE_ROLES, { eventId: id });
  const detail = await loadEvent(context.supabase, id);
  if (!detail) notFound();
  const overview = await loadOverview(context.supabase, id);

  const when = (iso: string | null) => (iso ? formatDayTime(new Date(iso)) : t.devices.never);
  const deviceColumns: Column<DeviceRow>[] = [
    { key: "label", header: t.devices.columns.label, cell: (d) => d.label },
    {
      key: "agent",
      header: t.devices.columns.agent,
      cell: (d) => `${d.agent ?? t.incidents.unnamed}${d.phone_tail ? ` (•• ${d.phone_tail})` : ""}`,
    },
    { key: "seen", header: t.devices.columns.seen, cell: (d) => when(d.last_seen_at) },
    {
      key: "clock",
      header: t.devices.columns.clock,
      cell: (d) =>
        d.clock_offset_ms === null
          ? t.incidents.unnamed
          : Math.abs(d.clock_offset_ms) > 120_000
            ? t.devices.clockOff(Math.round(Math.abs(d.clock_offset_ms) / 1000))
            : t.devices.clockOk,
    },
    { key: "scans", header: t.devices.columns.scans, cell: (d) => String(d.scans), numeric: true },
    {
      key: "actions",
      header: t.devices.columns.actions,
      cell: (d) => (d.revoked_at ? t.devices.revoked : <RevokeDeviceButton deviceId={d.id} label={d.label} />),
    },
  ];
  const incidentColumns: Column<IncidentRow>[] = [
    { key: "kind", header: t.incidents.columns.kind, cell: (i) => t.incidents.kinds[i.kind] },
    {
      key: "person",
      header: t.incidents.columns.person,
      cell: (i) => (i.person ? `${i.person}${i.ref ? ` (${i.ref})` : ""}` : t.incidents.unnamed),
    },
    { key: "device", header: t.incidents.columns.device, cell: (i) => i.device ?? t.incidents.unnamed },
    { key: "when", header: t.incidents.columns.when, cell: (i) => formatDayTime(new Date(i.created_at)) },
    {
      key: "action",
      header: t.incidents.columns.action,
      cell: (i) =>
        i.resolved_at ? `${t.incidents.resolved} : ${i.resolution ?? ""}` : <ResolveIncidentForm incidentId={i.id} />,
    },
  ];

  return (
    <StaffShell title={t.title} lead={t.lead} back={{ href: `/staff/evenements/${id}`, label: detail.event.name }}>
      <div className="flex flex-col gap-(--space-stack)">
        <dl className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Card>
            <dt className="text-sm text-muted">{t.stats.present}</dt>
            <dd className="text-3xl font-extrabold">{overview.present}</dd>
          </Card>
          <Card>
            <dt className="text-sm text-muted">{t.stats.scans}</dt>
            <dd className="text-3xl font-extrabold">{overview.scans}</dd>
          </Card>
        </dl>

        <section aria-labelledby="devices">
          <h2 id="devices" className="h-sub mb-3">
            {t.devices.title}
          </h2>
          {overview.devices.length === 0 ? (
            <EmptyState title={t.devices.empty} />
          ) : (
            <DataTable
              caption={t.devices.caption}
              columns={deviceColumns}
              rows={overview.devices}
              rowKey={(d) => d.id}
            />
          )}
        </section>

        <section aria-labelledby="incidents">
          <h2 id="incidents" className="h-sub mb-3">
            {t.incidents.title}
          </h2>
          {overview.incidents.length === 0 ? (
            <EmptyState title={t.incidents.empty} />
          ) : (
            <DataTable
              caption={t.incidents.caption}
              columns={incidentColumns}
              rows={overview.incidents}
              rowKey={(i) => i.id}
            />
          )}
        </section>

        <div className="grid grid-cols-1 gap-(--space-stack) min-[1100px]:grid-cols-2">
          <Card className="@container">
            <h2 className="h-sub mb-2">{t.supervisor.title}</h2>
            <p className="mb-2">{t.supervisor.lead}</p>
            <p className="mb-4 font-medium">{overview.supervisor_pin_set ? t.supervisor.set : t.supervisor.notSet}</p>
            <SupervisorPinForm eventId={id} />
          </Card>
          <Card>
            <h2 className="h-sub mb-2">{t.sheet.title}</h2>
            <p className="mb-4">{t.sheet.lead}</p>
            <Button asChild variant="secondary">
              <Link href={`/staff/evenements/${id}/accueil/feuille`}>{t.sheet.open}</Link>
            </Button>
          </Card>
        </div>
      </div>
    </StaffShell>
  );
}
