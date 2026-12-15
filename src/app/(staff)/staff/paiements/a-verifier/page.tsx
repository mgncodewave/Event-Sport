import type { Metadata } from "next";
import { AlertTriangle, FileCheck2, FileWarning, Image as ImageIcon, UserX } from "lucide-react";
import { z } from "zod";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { LabeledSelect } from "@/components/ui/form-field";
import { EmptyState } from "@/components/ui/layout";
import { Badge } from "@/components/ui/status-badge";
import { VerifyManualDialog } from "@/features/payments/manual-forms";
import { formatDayTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import type { Database } from "@/lib/supabase/database.types";
import { listEvents } from "@/server/events/queries";
import { guardStaffPage } from "@/server/events/page-guard";
import { sec_payments } from "@/messages/sections/payments";

const messages = { payments: sec_payments } as const;

const t = messages.payments.manualStaff;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

type Row = Database["public"]["Functions"]["manual_payments_to_verify"]["Returns"][number];

const filtersSchema = z.object({
  evenement: z.uuid().optional().catch(undefined),
  operateur: z.enum(["airtel", "moov"]).optional().catch(undefined),
  attente: z.enum(["24h"]).optional().catch(undefined),
});

/**
 * E2: the declared transfers waiting for a check, oldest first, across the events this account checks (or one).
 * The database returns only the events where the account is finance or manager; a forged event filter shows nothing.
 */
export default async function ManualQueuePage({ searchParams }: PageProps<"/staff/paiements/a-verifier">) {
  const context = await guardStaffPage(["finance", "event_manager"]);
  const filters = filtersSchema.parse(await searchParams);
  const [{ data, error }, events] = await Promise.all([
    context.supabase.rpc("manual_payments_to_verify", {
      p_event_id: filters.evenement ?? null,
      p_operator: filters.operateur ?? null,
      p_limit: 200,
    }),
    listEvents(context.supabase),
  ]);
  if (error) throw new Error("manual_queue_failed");
  const now = new Date();
  const hoursOf = (row: Row) => Math.floor((now.getTime() - new Date(row.declared_at).getTime()) / 3_600_000);
  const rows = (data ?? []).filter((row) => filters.attente !== "24h" || hoursOf(row) >= 24);
  const query = new URLSearchParams(
    Object.entries(filters).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  ).toString();
  const here = `/staff/paiements/a-verifier${query ? `?${query}` : ""}`;

  const columns: Column<Row>[] = [
    {
      key: "participant",
      header: t.columns.participant,
      cell: (row) => (
        <div className="flex flex-col">
          <span className="font-bold break-words">{row.participant_name}</span>
          <span className="text-sm text-muted">{row.event_name}</span>
          <span className="font-mono text-sm">{row.unique_reference}</span>
        </div>
      ),
    },
    { key: "amount", header: t.columns.amount, numeric: true, cell: (row) => formatFcfa(row.amount_fcfa) },
    {
      key: "transfer",
      header: t.columns.transfer,
      cell: (row) => (
        <div className="flex flex-col text-sm">
          <span className="font-medium">{messages.payments.panel[row.operator]}</span>
          <span className="font-mono break-all">{row.transaction_id}</span>
          <span>{row.payer_masked}</span>
          <span className="text-muted">{t.paidAt(formatDayTime(new Date(row.declared_paid_at)))}</span>
          <span className="text-muted">{t.declaration(row.declaration_count)}</span>
        </div>
      ),
    },
    {
      key: "age",
      header: t.columns.age,
      cell: (row) => {
        const hours = hoursOf(row);
        return hours >= 24 ? (
          <Badge tone="warning" icon={AlertTriangle}>
            {t.waitedFor(hours)}
          </Badge>
        ) : (
          <span>{t.waitedFor(hours)}</span>
        );
      },
    },
    {
      key: "checks",
      header: t.columns.checks,
      cell: (row) => (
        <ul className="flex flex-col gap-1 text-sm">
          <li className="flex items-center gap-1.5">
            {row.documents_ok ? (
              <FileCheck2 aria-hidden className="size-4 text-green" />
            ) : (
              <FileWarning aria-hidden className="size-4 text-warning" />
            )}
            {row.documents_ok ? t.documentsOk : t.documentsMissing}
          </li>
          {row.same_sender > 0 && (
            <li className="flex items-center gap-1.5 font-medium text-danger">
              <AlertTriangle aria-hidden className="size-4" />
              {t.sameSender(row.same_sender)}
            </li>
          )}
          {row.self_file && (
            <li className="flex items-center gap-1.5 font-medium">
              <UserX aria-hidden className="size-4" />
              {t.ownFile}
            </li>
          )}
          <li>
            {row.has_proof ? (
              <a
                href={`/api/paiements/manuel/preuve/${row.payment_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 text-forest underline"
              >
                <ImageIcon aria-hidden className="size-4" />
                {t.proof}
              </a>
            ) : (
              <span className="text-muted">{t.noProof}</span>
            )}
          </li>
        </ul>
      ),
    },
    {
      key: "action",
      header: t.columns.action,
      cell: (row) =>
        row.self_file ? null : (
          <VerifyManualDialog
            eventId={row.event_id}
            paymentId={row.payment_id}
            participant={row.participant_name}
            expectedFcfa={row.amount_fcfa}
            next={here}
          />
        ),
    },
  ];

  return (
    <StaffShell
      title={t.title}
      lead={t.lead}
      back={{ href: "/staff/paiements", label: messages.payments.finance.eventsTitle }}
    >
      <div className="flex flex-col gap-(--space-stack)">
        <p className="rounded-field border border-warning/40 bg-warning-bg p-3 font-medium">{t.warning}</p>
        <form method="get" aria-label={t.filters} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-4">
          <LabeledSelect
            label={t.event}
            name="evenement"
            defaultValue={filters.evenement ?? ""}
            options={[
              { value: "", label: t.allEvents },
              ...events
                .filter((event) => event.status !== "draft")
                .map((event) => ({ value: event.id, label: event.name })),
            ]}
          />
          <LabeledSelect
            label={t.operator}
            name="operateur"
            defaultValue={filters.operateur ?? ""}
            options={[
              { value: "", label: t.allOperators },
              { value: "airtel", label: messages.payments.panel.airtel },
              { value: "moov", label: messages.payments.panel.moov },
            ]}
          />
          <LabeledSelect
            label={t.columns.age}
            name="attente"
            defaultValue={filters.attente ?? ""}
            options={[
              { value: "", label: t.allDelays },
              { value: "24h", label: t.late },
            ]}
          />
          <Button type="submit" variant="secondary">
            {t.apply}
          </Button>
        </form>
        {rows.length === 0 ? (
          <EmptyState title={t.empty} />
        ) : (
          <DataTable caption={t.caption} columns={columns} rows={rows} rowKey={(row) => row.payment_id} />
        )}
      </div>
    </StaffShell>
  );
}
