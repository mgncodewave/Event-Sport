import type { Metadata } from "next";
import { StaffShell } from "@/components/app/staff-shell";
import { Badge } from "@/components/ui/status-badge";
import { Ban } from "lucide-react";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Card, EmptyState } from "@/components/ui/layout";
import { AddMemberForm, MemberRowActions } from "@/features/team/forms";
import type { Database } from "@/lib/supabase/database.types";
import { guardStaffPage } from "@/server/events/page-guard";
import { sec_orgTeam } from "@/messages/sections/orgTeam";

const t = sec_orgTeam;
export const metadata: Metadata = { title: t.metaTitle, robots: { index: false } };
export const instant = false;

type Member = Database["public"]["Functions"]["org_team_list"]["Returns"][number];
type Grant = { member_id: string; role: keyof typeof t.roleLabels; event_id: string | null };

/** Team of the organization (organizer space): accounts and organization-wide roles. The rules live in the database. */
export default async function TeamPage() {
  const context = await guardStaffPage(["event_manager"]);
  const organizationId = context.roles.find((g) => g.role === "event_manager" && !g.eventId)?.organizationId;
  if (!organizationId) return guardStaffPage(["platform_admin"]).then(() => null);

  const { data, error } = await context.supabase.rpc("org_team_list", { p_organization_id: organizationId });
  if (error) throw new Error("team_failed");
  const members: Member[] = data ?? [];
  const grantsOf = (m: Member) => (Array.isArray(m.roles) ? (m.roles as unknown as Grant[]) : []);

  const columns: Column<Member>[] = [
    {
      key: "person",
      header: t.columns.person,
      cell: (m) => (
        <div className="flex flex-col gap-1">
          <strong>{[m.first_name, m.last_name].filter(Boolean).join(" ") || m.email || t.unnamed}</strong>
          <span className="text-muted">{m.email}</span>
          {m.profile_id === context.userId ? <span className="text-muted">{t.you}</span> : null}
        </div>
      ),
    },
    {
      key: "roles",
      header: t.columns.roles,
      cell: (m) => (
        <ul className="flex flex-col gap-3">
          {grantsOf(m).map((g) => (
            <li key={g.member_id} className="flex flex-col gap-2">
              <span>
                {t.roleLabels[g.role]}
                {g.event_id ? <span className="text-muted"> ({t.eventScope})</span> : null}
              </span>
              {g.event_id || g.role === "door_agent" || m.suspended ? null : (
                <MemberRowActions
                  memberId={g.member_id}
                  role={g.role as "finance"}
                  editable={m.profile_id !== context.userId}
                />
              )}
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: "status",
      header: t.columns.status,
      cell: (m) =>
        m.suspended ? (
          <Badge tone="danger" icon={Ban}>
            {t.suspended}
          </Badge>
        ) : (
          <span>{m.email_confirmed ? t.confirmed : t.pending}</span>
        ),
    },
  ];

  return (
    <StaffShell title={t.title} lead={t.lead}>
      <div className="grid grid-cols-1 gap-(--space-stack) min-[1360px]:grid-cols-[minmax(0,1fr)_24rem] min-[1360px]:items-start">
        {members.length === 0 ? (
          <EmptyState title={t.empty} />
        ) : (
          <DataTable caption={t.caption} columns={columns} rows={members} rowKey={(m) => m.profile_id} />
        )}
        <Card className="@container max-w-2xl min-[1360px]:max-w-none">
          <h2 className="h-sub mb-2">{t.add.title}</h2>
          <p className="mb-4">{t.add.lead}</p>
          <AddMemberForm organizationId={organizationId} />
        </Card>
      </div>
    </StaffShell>
  );
}
