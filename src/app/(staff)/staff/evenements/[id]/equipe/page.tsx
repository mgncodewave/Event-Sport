import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState, Card } from "@/components/ui/layout";
import { GrantRoleForm, RevokeButton } from "@/features/events/team-forms";
import { formatDayTime } from "@/lib/dates";
import { loadEvent, loadTeam, type TeamMember } from "@/server/events/queries";
import { guardStaffPage, MANAGE_ROLES } from "@/server/events/page-guard";
import { sec_events } from "@/messages/sections/events";

const messages = { events: sec_events } as const;

const t = messages.events.team;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** Event team (M03-08, SEC-07): roles limited to this event and to a date. */
export default async function EventTeamPage({ params }: PageProps<"/staff/evenements/[id]/equipe">) {
  const { id } = await params;
  const context = await guardStaffPage(MANAGE_ROLES, { eventId: id });
  const detail = await loadEvent(context.supabase, id);
  if (!detail) notFound();
  const team = await loadTeam(context.supabase, id);

  const person = (m: TeamMember) => {
    const name = [m.firstName, m.lastName].filter(Boolean).join(" ") || t.unnamed;
    return m.phoneTail ? `${name} (•• ${m.phoneTail})` : name;
  };
  const roleLabel = (m: TeamMember) => (m.role in t.roles ? t.roles[m.role as keyof typeof t.roles] : m.role);
  const columns: Column<TeamMember>[] = [
    { key: "person", header: t.columns.person, cell: person },
    { key: "role", header: t.columns.role, cell: roleLabel },
    {
      key: "expires",
      header: t.columns.expires,
      cell: (m) => (m.expiresAt ? formatDayTime(new Date(m.expiresAt)) : "—"),
    },
    {
      key: "actions",
      header: t.columns.actions,
      cell: (m) => <RevokeButton eventId={id} memberId={m.memberId} label={t.revokeLabel(person(m), roleLabel(m))} />,
    },
  ];

  return (
    <StaffShell title={t.title} lead={t.lead} back={{ href: `/staff/evenements/${id}`, label: detail.event.name }}>
      <div className="grid grid-cols-1 gap-(--space-stack) min-[1360px]:grid-cols-[minmax(0,1fr)_22rem] min-[1360px]:items-start">
        {team.length === 0 ? (
          <EmptyState title={t.empty} />
        ) : (
          <DataTable caption={t.listCaption} columns={columns} rows={team} rowKey={(m) => m.memberId} />
        )}
        {detail.event.status !== "cancelled" && (
          <Card className="@container max-w-2xl min-[1360px]:max-w-none">
            <h2 className="h-sub mb-4">{t.addTitle}</h2>
            <GrantRoleForm eventId={id} />
          </Card>
        )}
      </div>
    </StaffShell>
  );
}
