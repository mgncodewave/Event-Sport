import type { Metadata } from "next";
import Link from "next/link";
import { StaffShell } from "@/components/app/staff-shell";
import { Ban } from "lucide-react";
import { Badge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { LabeledInput } from "@/components/ui/form-field";
import { Card, EmptyState } from "@/components/ui/layout";
import { formatDayTime } from "@/lib/dates";
import type { Database } from "@/lib/supabase/database.types";
import { GrantForm, RoleRowActions, SuspendControl } from "@/features/accounts/forms";
import { guardStaffPage } from "@/server/events/page-guard";
import { sec_accountsAdmin } from "@/messages/sections/accountsAdmin";

const messages = { accountsAdmin: sec_accountsAdmin } as const;

const t = messages.accountsAdmin;
export const metadata: Metadata = { title: t.metaTitle, robots: { index: false } };
export const instant = false;

const PAGE_SIZE = 30;
type Account = Database["public"]["Functions"]["staff_accounts_list"]["Returns"][number];
type Grant = { member_id: string; role: keyof typeof t.roleLabels; organization_id: string; organization: string };

/** Staff account management (S24): platform admins only. The rules (no self-elevation, last admin) live in the database. */
export default async function AccountsPage({ searchParams }: PageProps<"/staff/administration/comptes">) {
  const context = await guardStaffPage(["platform_admin"]);
  const query = await searchParams;
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const search = (first(query.q) ?? "").trim().slice(0, 80);
  const page = Math.max(1, Number.parseInt(first(query.page) ?? "1", 10) || 1);

  const { data, error } = await context.supabase.rpc("staff_accounts_list", {
    p_search: search || undefined,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) throw new Error("accounts_failed");
  const accounts: Account[] = data ?? [];
  const total = Number(accounts[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const grantsOf = (a: Account) => (Array.isArray(a.roles) ? (a.roles as unknown as Grant[]) : []);

  const organizations = new Map<string, string>();
  for (const a of accounts) for (const g of grantsOf(a)) organizations.set(g.organization_id, g.organization);
  for (const g of context.roles)
    if (g.organizationId && !organizations.has(g.organizationId))
      organizations.set(g.organizationId, g.organizationId.slice(0, 8));

  const href = (n: number) => {
    const p = new URLSearchParams();
    if (search) p.set("q", search);
    if (n > 1) p.set("page", String(n));
    const qs = p.toString();
    return `/staff/administration/comptes${qs ? `?${qs}` : ""}`;
  };

  const columns: Column<Account>[] = [
    {
      key: "person",
      header: t.columns.person,
      cell: (a) => (
        <div className="flex flex-col gap-1">
          <strong>{[a.first_name, a.last_name].filter(Boolean).join(" ") || a.email}</strong>
          <span className="text-muted">{a.email}</span>
          {a.suspended ? (
            <Badge tone="danger" icon={Ban}>
              {t.suspended}
            </Badge>
          ) : null}
          {a.profile_id === context.userId ? <span className="text-muted">{t.you}</span> : null}
        </div>
      ),
    },
    {
      key: "roles",
      header: t.columns.roles,
      cell: (a) => (
        <ul className="flex flex-col gap-3">
          {grantsOf(a).map((g) => (
            <li key={g.member_id} className="flex flex-col gap-2">
              <span>
                {t.roleLabels[g.role]} <span className="text-muted">({g.organization})</span>
              </span>
              {a.suspended || g.role === "door_agent" ? null : (
                <RoleRowActions
                  memberId={g.member_id}
                  role={g.role as "event_manager"}
                  editable={a.profile_id !== context.userId}
                />
              )}
            </li>
          ))}
        </ul>
      ),
    },
    {
      key: "last",
      header: t.columns.lastSignIn,
      cell: (a) => (a.last_sign_in_at ? formatDayTime(new Date(a.last_sign_in_at)) : t.never),
    },
    {
      key: "actions",
      header: t.columns.actions,
      cell: (a) =>
        a.profile_id === context.userId ? null : <SuspendControl profileId={a.profile_id} suspended={a.suspended} />,
    },
  ];

  return (
    <StaffShell title={t.title} lead={t.lead}>
      <div className="flex flex-col gap-(--space-stack)">
        <Link href="/staff/administration" className="font-semibold underline">
          {t.back}
        </Link>
        <form method="get" className="flex flex-wrap items-end gap-3">
          <LabeledInput label={t.search} name="q" defaultValue={search} maxLength={80} />
          <Button type="submit">{t.searchAction}</Button>
        </form>
        {accounts.length === 0 ? (
          <EmptyState title={t.empty} />
        ) : (
          <DataTable caption={t.caption} columns={columns} rows={accounts} rowKey={(a) => a.profile_id} />
        )}
        {pages > 1 ? (
          <nav aria-label="Pagination" className="flex items-center gap-3">
            {page > 1 ? <Link href={href(page - 1)}>Précédent</Link> : null}
            <span>
              {page} / {pages}
            </span>
            {page < pages ? <Link href={href(page + 1)}>Suivant</Link> : null}
          </nav>
        ) : null}
        <Card>
          <h2 className="h-sub mb-2">{t.grant.title}</h2>
          <p className="mb-3">{t.grant.lead}</p>
          <GrantForm organizations={[...organizations].map(([id, name]) => ({ id, name }))} />
        </Card>
      </div>
    </StaffShell>
  );
}
