import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Receipt } from "lucide-react";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Card } from "@/components/ui/layout";
import { DeskPanel } from "@/features/payments/desk-panel";
import { formatTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { guardStaffPage } from "@/server/events/page-guard";
import { loadBook, loadOpenSession, type BookLine } from "@/server/payments/desk-queries";
import { loadEventName } from "@/server/payments/event-name";
import { sec_payments } from "@/messages/sections/payments";

const messages = { payments: sec_payments } as const;

const t = messages.payments.desk;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

const DESK_ROLES = ["door_agent", "finance", "event_manager"] as const;

/** S15 Guichet: the agent opens their cash, finds a file, collects, and sees their book. Someone else closes it. */
export default async function DeskPage({ params }: PageProps<"/staff/evenements/[id]/guichet">) {
  const { id } = await params;
  const context = await guardStaffPage(DESK_ROLES, { eventId: id });
  const event = await loadEventName(context.supabase, id);
  if (!event) notFound();

  const session = await loadOpenSession(context.supabase, context.userId);
  const here = session !== null && session.eventId === id;
  let book: BookLine[] = [];
  if (session && here) {
    try {
      book = await loadBook(context.supabase, session.id);
    } catch {
      notFound();
    }
  }
  const total = book.reduce((sum, line) => sum + line.amountFcfa, 0);

  const columns: Column<BookLine>[] = [
    {
      key: "number",
      header: t.book.number,
      cell: (line) => <span className="font-bold tabular-nums">{String(line.receiptNumber).padStart(5, "0")}</span>,
    },
    { key: "participant", header: t.book.participant, cell: (line) => line.participantLabel },
    { key: "code", header: t.book.code, cell: (line) => <span className="font-mono">{line.deskCode}</span> },
    { key: "time", header: t.book.time, cell: (line) => formatTime(new Date(line.collectedAt)) },
    { key: "amount", header: t.book.amount, numeric: true, cell: (line) => formatFcfa(line.amountFcfa) },
    {
      key: "receipt",
      header: t.done.receipt,
      cell: (line) => (
        <Button asChild size="sm" variant="ghost">
          <Link href={`/staff/evenements/${id}/guichet/recu/${line.paymentId}`}>
            <Receipt aria-hidden className="size-4" />
            {t.book.number} {String(line.receiptNumber).padStart(5, "0")}
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <StaffShell
      title={`${t.title} · ${event.name}`}
      lead={t.lead}
      back={{ href: `/staff/evenements/${id}`, label: t.back }}
    >
      <div className="flex flex-col gap-(--space-stack)">
        <Card>
          <DeskPanel
            eventId={id}
            sessionOpen={here}
            openedAt={here && session ? session.openedAt : null}
            otherEventOpen={session !== null && !here}
          />
        </Card>

        {here && (
          <Card>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="h-sub">{t.book.title}</h2>
              <p className="text-muted">{t.book.count(book.length)}</p>
            </div>
            {book.length === 0 ? (
              <p className="mt-3 text-muted">{t.book.empty}</p>
            ) : (
              <div className="mt-3 flex flex-col gap-4">
                <DataTable caption={t.book.caption} columns={columns} rows={book} rowKey={(line) => line.paymentId} />
                <p className="flex flex-wrap items-baseline justify-end gap-3">
                  <span className="text-muted">{t.book.total}</span>
                  <span className="text-3xl font-extrabold text-ink tabular-nums">{formatFcfa(total)}</span>
                </p>
              </div>
            )}
            <p className="mt-4 max-w-prose text-sm text-muted">{t.session.closeNote}</p>
          </Card>
        )}
      </div>
    </StaffShell>
  );
}
