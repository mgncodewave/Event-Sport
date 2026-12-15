import type { Metadata } from "next";
import Link from "next/link";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { LabeledInput, LabeledSelect } from "@/components/ui/form-field";
import { Card, EmptyState } from "@/components/ui/layout";
import { formatDayTime } from "@/lib/dates";
import type { Database } from "@/lib/supabase/database.types";
import { guardStaffPage } from "@/server/events/page-guard";
import { sec_adminConsole } from "@/messages/sections/adminConsole";
import { sec_staff } from "@/messages/sections/staff";
import { z } from "zod";

const messages = { adminConsole: sec_adminConsole, staff: sec_staff } as const;

const t = messages.adminConsole;
export const metadata: Metadata = { title: t.metaTitle, robots: { index: false } };
export const instant = false;

const PAGE_SIZE = 50;
type Entry = Database["public"]["Functions"]["audit_search"]["Returns"][number];
const CATEGORIES = [
  "security",
  "roles",
  "events",
  "registrations",
  "documents",
  "finance",
  "checkin",
  "exports",
  "system",
] as const;
const healthKeys = Object.keys(t.health.items) as (keyof typeof t.health.items)[];

/** Platform administration (S24): technical health board and read-only audit log. Platform admins only (aal2). */
export default async function AdministrationPage({ searchParams }: PageProps<"/staff/administration">) {
  const context = await guardStaffPage(["platform_admin"]);
  const query = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const category = z.enum(CATEGORIES).safeParse(first(query.categorie));
  const action = (first(query.action) ?? "").trim().slice(0, 60);
  const day = z.iso.date();
  const from = day.safeParse(first(query.du));
  const to = day.safeParse(first(query.au));
  const page = Math.max(1, Number.parseInt(first(query.page) ?? "1", 10) || 1);

  const [health, audit] = await Promise.all([
    context.supabase.rpc("platform_health"),
    context.supabase.rpc("audit_search", {
      p_category: category.success ? category.data : undefined,
      p_action: action || undefined,
      p_from: from.success ? `${from.data}T00:00:00+01:00` : undefined,
      // The last day is included: the bound is the start of the next one.
      p_to: to.success
        ? new Date(new Date(`${to.data}T00:00:00+01:00`).getTime() + 86_400_000).toISOString()
        : undefined,
      p_limit: PAGE_SIZE,
      p_offset: (page - 1) * PAGE_SIZE,
    }),
  ]);
  if (health.error || audit.error) throw new Error("administration_failed");
  const counters = (health.data ?? {}) as Record<string, number | string | null>;
  const entries: Entry[] = audit.data ?? [];
  const total = Number(entries[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (nextPage: number) => {
    const p = new URLSearchParams();
    if (category.success) p.set("categorie", category.data);
    if (action) p.set("action", action);
    if (from.success) p.set("du", from.data);
    if (to.success) p.set("au", to.data);
    if (nextPage > 1) p.set("page", String(nextPage));
    const qs = p.toString();
    return `/staff/administration${qs ? `?${qs}` : ""}`;
  };

  const columns: Column<Entry>[] = [
    { key: "at", header: t.audit.columns.at, cell: (e) => formatDayTime(new Date(e.at)) },
    { key: "category", header: t.audit.columns.category, cell: (e) => e.category },
    { key: "action", header: t.audit.columns.action, cell: (e) => e.action },
    {
      key: "actor",
      header: t.audit.columns.actor,
      cell: (e) => (e.actor_id ? `${e.actor_role ?? ""} ${e.actor_id.slice(0, 8)}`.trim() : t.audit.system),
    },
    {
      key: "target",
      header: t.audit.columns.target,
      cell: (e) => (e.target_type ? `${e.target_type} ${e.target_id ?? ""}`.trim() : ""),
    },
  ];
  const categoryOptions = [
    { value: "", label: t.audit.allCategories },
    ...CATEGORIES.map((c) => ({ value: c, label: c })),
  ];
  const lastAudit = counters.last_audit_at ? formatDayTime(new Date(String(counters.last_audit_at))) : "";

  return (
    <StaffShell title={t.title} lead={t.lead}>
      <div className="flex flex-col gap-(--space-stack)">
        <Link href="/staff/administration/comptes" className="font-semibold underline">
          {t.accountsLink}
        </Link>
        <Link href="/staff/administration/organisateurs" className="font-semibold underline">
          {messages.staff.applications.title}
        </Link>
        <section aria-labelledby="health">
          <h2 id="health" className="h-sub mb-3">
            {t.health.title}
          </h2>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-[1100px]:grid-cols-3">
            {healthKeys.map((key) => (
              <Card key={key}>
                <dt className="text-sm text-muted">{t.health.items[key]}</dt>
                <dd className="text-3xl font-extrabold">{String(counters[key] ?? 0)}</dd>
              </Card>
            ))}
          </dl>
          <p className="mt-3 text-sm text-muted">
            {t.health.lastAudit} : {lastAudit}. {t.health.backup}
          </p>
        </section>

        <section aria-labelledby="audit" className="flex flex-col gap-3">
          <h2 id="audit" className="h-sub">
            {t.audit.title}
          </h2>
          <p>{t.audit.lead}</p>
          <form
            method="get"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 min-[1100px]:grid-cols-[1fr_2fr_1fr_1fr_auto] min-[1100px]:items-end"
          >
            <LabeledSelect
              label={t.audit.category}
              name="categorie"
              defaultValue={category.success ? category.data : ""}
              options={categoryOptions}
            />
            <LabeledInput label={t.audit.action} name="action" defaultValue={action} maxLength={60} />
            <LabeledInput label={t.audit.from} type="date" name="du" defaultValue={from.success ? from.data : ""} />
            <LabeledInput label={t.audit.to} type="date" name="au" defaultValue={to.success ? to.data : ""} />
            <Button type="submit">{t.audit.filter}</Button>
          </form>
          <p className="font-medium" role="status">
            {t.audit.total(total)}
          </p>
          {entries.length === 0 ? (
            <EmptyState title={t.audit.empty} />
          ) : (
            <DataTable caption={t.audit.caption} columns={columns} rows={entries} rowKey={(e) => String(e.id)} />
          )}
          {pages > 1 && (
            <nav aria-label={t.audit.caption} className="flex items-center justify-between gap-3">
              {page > 1 ? (
                <Button asChild variant="secondary">
                  <Link href={href(page - 1)}>{t.audit.previous}</Link>
                </Button>
              ) : (
                <span />
              )}
              <span>
                {page} / {pages}
              </span>
              {page < pages ? (
                <Button asChild variant="secondary">
                  <Link href={href(page + 1)}>{t.audit.next}</Link>
                </Button>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>
      </div>
    </StaffShell>
  );
}
