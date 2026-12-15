import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ShieldAlert, UserPlus } from "lucide-react";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/layout";
import { Badge } from "@/components/ui/status-badge";
import {
  FILTER_PARAM,
  QUEUE_FILTERS,
  applyQueueFilter,
  parseQueueFilter,
  waitingMinutes,
} from "@/features/documents/review-rules";
import type { QueueRow } from "@/features/documents/review-types";
import { loadReviewQueue } from "@/server/documents/review-queries";
import { loadEvent } from "@/server/events/queries";
import { guardStaffPage } from "@/server/events/page-guard";
import { sec_documents } from "@/messages/sections/documents";

const messages = { documents: sec_documents } as const;

const t = messages.documents.review;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

const REVIEW_ROLES = ["document_verifier", "event_manager"] as const;

/** S13 File d'attente: the files whose papers wait for a decision, the oldest first (M06-03, doc 09 §6). */
export default async function DocumentQueuePage({
  params,
  searchParams,
}: PageProps<"/staff/evenements/[id]/documents">) {
  const { id } = await params;
  const context = await guardStaffPage(REVIEW_ROLES, { eventId: id });
  const detail = await loadEvent(context.supabase, id);
  if (!detail) notFound();
  const filter = parseQueueFilter((await searchParams).filtre);

  let all: QueueRow[];
  try {
    all = await loadReviewQueue(context.supabase, id);
  } catch {
    notFound(); // not allowed for this event looks like a page that does not exist
  }
  const now = new Date();
  // Three refusals pass a file to a manager: it lives in its own list, for the people who may decide it.
  const escalated = all.filter((row) => row.refusals >= 3);
  const rows = applyQueueFilter(
    all.filter((row) => row.refusals < 3),
    filter,
  );
  // A manager sees a file only from its third refusal: say so when files wait for a verifier, never a bare "nothing".
  const isVerifier = context.roles.some(
    (grant) => grant.role === "document_verifier" && (grant.eventId === null || grant.eventId === id),
  );
  let awaitingVerifier = 0;
  if (!isVerifier && filter === "all" && rows.length === 0) {
    const { data } = await context.supabase.rpc("event_registration_rows", { p_event_id: id });
    awaitingVerifier = Math.max(
      0,
      (data ?? []).filter((row) => row.status === "documents_review").length - escalated.length,
    );
  }

  const link = (row: QueueRow) => (
    <Button asChild size="sm" variant="secondary">
      <Link
        href={`/staff/evenements/${id}/documents/${row.registrationId}`}
        aria-label={t.openFor(row.participantName)}
      >
        {t.open}
      </Link>
    </Button>
  );
  const columns: Column<QueueRow>[] = [
    {
      key: "person",
      header: t.columns.person,
      cell: (row) => (
        <span className="flex flex-col">
          <span className="font-bold">{row.participantName}</span>
          <span className="text-muted">{row.categoryLabel}</span>
        </span>
      ),
    },
    {
      key: "age",
      header: t.columns.age,
      cell: (row) => (
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="whitespace-nowrap">{t.yearsOld(row.ageAtReference)}</span>
          {row.isMinor && (
            <Badge tone="info" icon={AlertTriangle}>
              {t.minor}
            </Badge>
          )}
        </span>
      ),
    },
    {
      key: "documents",
      header: t.columns.documents,
      cell: (row) => (
        <span className="flex flex-col whitespace-nowrap">
          {t.pendingCount(row.pendingCount)}
          {row.refusals > 0 && <span className="font-medium text-warning">{t.refusalsCount(row.refusals)}</span>}
        </span>
      ),
    },
    {
      key: "waiting",
      header: t.columns.waiting,
      cell: (row) => <span className="whitespace-nowrap">{t.waitingFor(waitingMinutes(row.waitingSince, now))}</span>,
    },
    { key: "open", header: t.columns.open, cell: link },
  ];

  const filterLabels = { all: t.filters.all, minors: t.filters.minors, refused: t.filters.refused };

  return (
    <StaffShell title={t.title} lead={t.lead} back={{ href: `/staff/evenements/${id}`, label: detail.event.name }}>
      <div className="flex flex-col gap-(--space-stack)">
        <nav aria-label={t.filters.label}>
          <ul className="flex flex-wrap gap-2">
            {QUEUE_FILTERS.map((value) => {
              const current = value === filter;
              const param = FILTER_PARAM[value];
              return (
                <li key={value}>
                  <Link
                    href={
                      param ? `/staff/evenements/${id}/documents?filtre=${param}` : `/staff/evenements/${id}/documents`
                    }
                    aria-current={current ? "page" : undefined}
                    className={`inline-flex min-h-11 items-center rounded-full border-2 px-4 text-sm font-semibold ${
                      current ? "border-ink bg-ink text-paper" : "border-line bg-surface text-ink hover:bg-paper"
                    }`}
                  >
                    {filterLabels[value]}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        {rows.length === 0 && awaitingVerifier > 0 ? (
          <EmptyState
            icon={UserPlus}
            title={t.awaitingVerifier(awaitingVerifier)}
            description={t.awaitingVerifierHint}
            action={
              <Button asChild variant="secondary" size="sm">
                <Link href={`/staff/evenements/${id}/equipe`}>{t.manageTeam}</Link>
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <EmptyState title={t.empty} description={t.emptyHint} />
        ) : (
          <DataTable caption={t.queueCaption} columns={columns} rows={rows} rowKey={(row) => row.registrationId} />
        )}
        <p className="max-w-prose text-sm text-muted">{t.escalationNote}</p>

        {escalated.length > 0 && (
          <section aria-labelledby="escalated-title" className="flex flex-col gap-3">
            <h2 id="escalated-title" className="h-sub flex items-center gap-2">
              <ShieldAlert aria-hidden className="size-5 text-warning" />
              {t.managerTitle}
            </h2>
            <p className="text-muted">{t.managerLead}</p>
            <DataTable
              caption={t.managerTitle}
              columns={columns}
              rows={escalated}
              rowKey={(row) => row.registrationId}
            />
          </section>
        )}
      </div>
    </StaffShell>
  );
}
