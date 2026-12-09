import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { FormField, Input, NativeSelect } from "@/components/ui/form-field";
import { Card, EmptyState } from "@/components/ui/layout";
import { StatusBadge, type RegistrationStatus } from "@/components/ui/status-badge";
import { loadEvent } from "@/server/events/queries";
import { guardStaffPage, MANAGE_ROLES } from "@/server/events/page-guard";
import type { Database } from "@/lib/supabase/database.types";
import { messages } from "@/messages/fr";
import { z } from "zod";

const t = messages.participantsAdmin;
export const metadata: Metadata = { title: t.metaTitle, robots: { index: false } };
export const instant = false;

const PAGE_SIZE = 50;
type Row = Database["public"]["Functions"]["participants_list"]["Returns"][number];

const statusSchema = z.enum(Object.keys(messages.registrationStatus) as [RegistrationStatus, ...RegistrationStatus[]]);

/** Participants of an event (S16): searchable, filterable, phones masked. The manager and platform admins only. */
export default async function ParticipantsPage({
  params,
  searchParams,
}: PageProps<"/staff/evenements/[id]/participants">) {
  const { id } = await params;
  const query = await searchParams;
  const context = await guardStaffPage(MANAGE_ROLES, { eventId: id });
  const detail = await loadEvent(context.supabase, id);
  if (!detail) notFound();

  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const search = (first(query.q) ?? "").slice(0, 80);
  const category = z.uuid().safeParse(first(query.categorie));
  const status = statusSchema.safeParse(first(query.statut));
  const page = Math.max(1, Number.parseInt(first(query.page) ?? "1", 10) || 1);

  const { data, error } = await context.supabase.rpc("participants_list", {
    p_event_id: id,
    p_search: search || undefined,
    p_category_id: category.success ? category.data : undefined,
    p_status: status.success ? status.data : undefined,
    p_limit: PAGE_SIZE,
    p_offset: (page - 1) * PAGE_SIZE,
  });
  if (error) throw new Error("participants_list_failed");
  const rows: Row[] = data ?? [];
  const total = Number(rows[0]?.total ?? 0);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (nextPage: number) => {
    const p = new URLSearchParams();
    if (search) p.set("q", search);
    if (category.success) p.set("categorie", category.data);
    if (status.success) p.set("statut", status.data);
    if (nextPage > 1) p.set("page", String(nextPage));
    const qs = p.toString();
    return `/staff/evenements/${id}/participants${qs ? `?${qs}` : ""}`;
  };

  const columns: Column<Row>[] = [
    { key: "ref", header: t.columns.ref, cell: (r) => r.ref },
    { key: "person", header: t.columns.person, cell: (r) => `${r.last_name} ${r.first_name}` },
    { key: "age", header: t.columns.age, cell: (r) => (r.age === null ? "" : String(r.age)), numeric: true },
    { key: "category", header: t.columns.category, cell: (r) => r.category },
    { key: "status", header: t.columns.status, cell: (r) => <StatusBadge status={r.status} /> },
    { key: "phone", header: t.columns.phone, cell: (r) => r.phone_masked ?? "" },
  ];
  const statusOptions = [
    { value: "", label: t.allStatuses },
    ...Object.entries(messages.registrationStatus)
      .filter(([key]) => key !== "draft")
      .map(([value, label]) => ({ value, label })),
  ];
  const categoryOptions = [
    { value: "", label: t.allCategories },
    ...detail.categories.map((c) => ({ value: c.id, label: c.label })),
  ];

  return (
    <StaffShell title={t.title} lead={t.lead} back={{ href: `/staff/evenements/${id}`, label: detail.event.name }}>
      <div className="flex flex-col gap-(--space-stack)">
        <form method="get" className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
          <FormField label={t.search}>
            {(f) => <Input {...f} name="q" defaultValue={search} maxLength={80} />}
          </FormField>
          <FormField label={t.columns.category}>
            {(f) => (
              <NativeSelect
                {...f}
                name="categorie"
                defaultValue={category.success ? category.data : ""}
                options={categoryOptions}
              />
            )}
          </FormField>
          <FormField label={t.columns.status}>
            {(f) => (
              <NativeSelect
                {...f}
                name="statut"
                defaultValue={status.success ? status.data : ""}
                options={statusOptions}
              />
            )}
          </FormField>
          <Button type="submit">{t.filter}</Button>
        </form>

        <p className="font-medium" role="status">
          {t.total(total)}
        </p>
        {rows.length === 0 ? (
          <EmptyState title={t.empty} />
        ) : (
          <DataTable caption={t.caption} columns={columns} rows={rows} rowKey={(r) => r.registration_id} />
        )}

        {pages > 1 && (
          <nav aria-label={t.caption} className="flex items-center justify-between gap-3">
            {page > 1 ? (
              <Button asChild variant="secondary">
                <Link href={href(page - 1)}>{t.previous}</Link>
              </Button>
            ) : (
              <span />
            )}
            <span>
              {page} / {pages}
            </span>
            {page < pages ? (
              <Button asChild variant="secondary">
                <Link href={href(page + 1)}>{t.next}</Link>
              </Button>
            ) : (
              <span />
            )}
          </nav>
        )}

        <Card>
          <h2 className="h-sub mb-2">{t.exports.title}</h2>
          <p className="mb-4">{t.exports.lead}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            {(["participants", "presence", "statistiques"] as const).map((type) => (
              <Button key={type} asChild variant="secondary">
                <a href={`/api/exports/${type}?evenement=${id}`}>{t.exports[type]}</a>
              </Button>
            ))}
          </div>
        </Card>
      </div>
    </StaffShell>
  );
}
