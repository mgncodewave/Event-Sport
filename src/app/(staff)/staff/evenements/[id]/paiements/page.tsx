import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Clock,
  Download,
  Smartphone,
  TimerOff,
  Undo2,
  Wallet,
  XCircle,
} from "lucide-react";
import { StaffShell } from "@/components/app/staff-shell";
import { Button } from "@/components/ui/button";
import { DataTable, type Column } from "@/components/ui/data-table";
import { Card, EmptyState } from "@/components/ui/layout";
import { StatTile } from "@/components/ui/stat-tile";
import { Badge, type Tone } from "@/components/ui/status-badge";
import {
  CloseCashDialog,
  RefundActions,
  RefundRequestDialog,
  SettingsForm,
  SettleDialog,
} from "@/features/payments/finance-forms";
import {
  ADMIN_VIEWS,
  FINANCE_VIEWS,
  SHARED_VIEWS,
  deskCode,
  isGapAlert,
  needsDoubleValidation,
  parseFinanceView,
  refundActions,
  totalsOf,
  verifyReason,
  type FinanceView,
} from "@/features/payments/finance-rules";
import { PaymentMethodForm } from "@/features/payments/manual-forms";
import { OPERATORS } from "@/features/payments/manual";
import { formatDayTime } from "@/lib/dates";
import { formatFcfa } from "@/lib/money";
import { canManageEvent, guardStaffPage } from "@/server/events/page-guard";
import { loadEventName } from "@/server/payments/event-name";
import { loadAllPaymentMethods } from "@/server/payments/manual";
import {
  PAYMENTS_SHOWN,
  loadCashSessions,
  loadFinanceMoney,
  loadLimits,
  type FinancePayment,
  type FinanceRefund,
  type FinanceSession,
} from "@/server/payments/finance-queries";
import { sec_payments } from "@/messages/sections/payments";

const messages = { payments: sec_payments } as const;

const t = messages.payments.finance;
export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

const STATUS_STYLE: Record<FinancePayment["status"], { tone: Tone; icon: typeof Clock }> = {
  pending: { tone: "warning", icon: Clock },
  confirmed: { tone: "success", icon: CheckCircle2 },
  failed: { tone: "danger", icon: XCircle },
  expired: { tone: "neutral", icon: TimerOff },
  mismatch: { tone: "warning", icon: AlertTriangle },
  awaiting_payment: { tone: "neutral", icon: Clock },
  declared: { tone: "info", icon: Clock },
  needs_info: { tone: "warning", icon: AlertTriangle },
  rejected: { tone: "danger", icon: XCircle },
};

const REFUND_TONE: Record<FinanceRefund["status"], Tone> = {
  requested: "warning",
  awaiting_second: "warning",
  approved: "info",
  rejected: "neutral",
  refunded: "success",
};

/** Money and cash of one event, for Finance (and the event's manager for the cash and the limits). */
export default async function FinancePage({ params, searchParams }: PageProps<"/staff/evenements/[id]/paiements">) {
  const { id } = await params;
  const context = await guardStaffPage(["finance", "event_manager"], { eventId: id });
  const event = await loadEventName(context.supabase, id);
  if (!event) notFound();

  const canMoney = context.roles.some(
    (grant) => grant.role === "finance" && (grant.eventId === null || grant.eventId === id),
  );
  // Read-only: the money actions stay with Finance, the database refuses them to anyone else.
  const canReadMoney = canMoney || context.roles.some((grant) => grant.role === "platform_admin");
  const canEditSettings = canManageEvent(context, id);
  const allowed: readonly FinanceView[] = canMoney ? FINANCE_VIEWS : canReadMoney ? ADMIN_VIEWS : SHARED_VIEWS;
  const view = parseFinanceView((await searchParams).vue, allowed);
  const now = new Date();

  let payments: FinancePayment[] = [];
  let refunds: FinanceRefund[] = [];
  let sessions: FinanceSession[] = [];
  try {
    if (canReadMoney) ({ payments, refunds } = await loadFinanceMoney(context.supabase, id));
    if (view === "caisses") sessions = await loadCashSessions(context.supabase, id);
  } catch {
    notFound();
  }
  const limits = await loadLimits(context.supabase, event.organizationId).catch(() => null);
  const canSetMethods = canMoney || canEditSettings;
  const methods = view === "reglages" && canSetMethods ? await loadAllPaymentMethods(context.supabase, id) : [];

  const totals = totalsOf(
    payments.map((p) => ({
      mode: p.mode,
      status: p.status,
      expires_at: p.expiresAt,
      amount_fcfa: p.amountFcfa,
      received_amount_fcfa: p.receivedFcfa,
    })),
  );
  const toVerify = payments.filter((p) =>
    verifyReason(
      {
        mode: p.mode,
        status: p.status,
        expires_at: p.expiresAt,
        amount_fcfa: p.amountFcfa,
        received_amount_fcfa: p.receivedFcfa,
      },
      now,
    ),
  );
  const openRefunds = refunds.filter((r) => ["requested", "awaiting_second", "approved"].includes(r.status));
  const refundedPayments = new Set(refunds.filter((r) => r.status !== "rejected").map((r) => r.paymentId));
  const bookOf = (sessionId: string) =>
    payments
      .filter((p) => p.cashSessionId === sessionId && p.status === "confirmed")
      .reduce((sum, p) => sum + p.amountFcfa, 0);

  const pill = (value: FinanceView) => {
    const current = value === view;
    return (
      <li key={value}>
        <Link
          href={`/staff/evenements/${id}/paiements?vue=${value}`}
          aria-current={current ? "page" : undefined}
          className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 px-4 text-sm font-semibold ${
            current ? "border-ink bg-ink text-paper" : "border-line bg-surface text-ink hover:bg-paper"
          }`}
        >
          {t.views[value]}
          {value === "a-verifier" && toVerify.length > 0 && (
            <span className="rounded-full bg-warning px-2 text-sm text-white">{toVerify.length}</span>
          )}
        </Link>
      </li>
    );
  };

  const paymentColumns: Column<FinancePayment>[] = [
    {
      key: "date",
      header: t.payments.columns.date,
      cell: (p) => <span className="md:whitespace-nowrap">{formatDayTime(new Date(p.createdAt))}</span>,
    },
    {
      key: "reference",
      header: t.payments.columns.reference,
      cell: (p) => <span className="font-mono text-sm break-all">{p.reference}</span>,
    },
    {
      key: "mode",
      header: t.payments.columns.mode,
      cell: (p) => (
        <span className="flex flex-col">
          <span>{t.payments.mode[p.mode]}</span>
          {p.operator && <span className="text-muted">{t.payments.operator[p.operator]}</span>}
        </span>
      ),
    },
    { key: "payer", header: t.payments.columns.payer, cell: (p) => p.payerMasked ?? t.payments.none },
    {
      key: "amount",
      header: t.payments.columns.amount,
      numeric: true,
      cell: (p) => (
        <span className="flex flex-col items-end">
          <span className="font-bold">{formatFcfa(p.amountFcfa)}</span>
          {p.receivedFcfa !== null && p.receivedFcfa !== p.amountFcfa && (
            <span className="text-muted">{t.payments.received(formatFcfa(p.receivedFcfa))}</span>
          )}
        </span>
      ),
    },
    {
      key: "status",
      header: t.payments.columns.status,
      cell: (p) => {
        const style = STATUS_STYLE[p.status];
        return (
          <span className="flex flex-wrap gap-1">
            <Badge tone={style.tone} icon={style.icon}>
              {t.payments.status[p.status]}
            </Badge>
            {p.late && (
              <Badge tone="info" icon={Clock}>
                {t.payments.late}
              </Badge>
            )}
          </span>
        );
      },
    },
    {
      key: "receipt",
      header: t.payments.columns.receipt,
      cell: (p) =>
        p.receiptNumber === null ? (
          t.payments.none
        ) : (
          <span className="font-bold tabular-nums">{String(p.receiptNumber).padStart(5, "0")}</span>
        ),
    },
    {
      key: "action",
      header: t.refunds.columns.action,
      cell: (p) =>
        canMoney && p.status === "confirmed" && p.mode !== "free" && !refundedPayments.has(p.id) ? (
          <RefundRequestDialog eventId={id} paymentId={p.id} label={p.reference} />
        ) : null,
    },
  ];

  const verifyColumns: Column<FinancePayment>[] = [
    {
      key: "payment",
      header: t.verify.columns.payment,
      cell: (p) => (
        <span className="flex flex-col">
          <span className="font-mono text-sm break-all">{p.reference}</span>
          <span className="text-muted">
            {formatDayTime(new Date(p.createdAt))} · {p.payerMasked ?? t.payments.none} · {formatFcfa(p.amountFcfa)}
          </span>
        </span>
      ),
    },
    {
      key: "why",
      header: t.verify.columns.why,
      cell: (p) => {
        const reason = verifyReason(
          {
            mode: p.mode,
            status: p.status,
            expires_at: p.expiresAt,
            amount_fcfa: p.amountFcfa,
            received_amount_fcfa: p.receivedFcfa,
          },
          now,
        );
        if (reason === "mismatch") {
          return t.verify.why.mismatch(formatFcfa(p.receivedFcfa ?? 0), formatFcfa(p.amountFcfa));
        }
        return reason ? t.verify.why[reason] : null;
      },
    },
    {
      key: "action",
      header: t.verify.columns.action,
      cell: (p) => <SettleDialog eventId={id} paymentId={p.id} label={p.reference} />,
    },
  ];

  const refundColumns: Column<FinanceRefund>[] = [
    {
      key: "when",
      header: t.refunds.columns.when,
      cell: (r) => <span className="md:whitespace-nowrap">{formatDayTime(new Date(r.createdAt))}</span>,
    },
    {
      key: "reference",
      header: t.refunds.columns.reference,
      cell: (r) => <span className="font-mono text-sm break-all">{r.reference}</span>,
    },
    {
      key: "reason",
      header: t.refunds.columns.reason,
      cell: (r) => (
        <span className="flex flex-col gap-1">
          <span>{t.refunds.reasons[r.reason]}</span>
          {r.priority && (
            <Badge tone="danger" icon={AlertTriangle}>
              {t.refunds.priority}
            </Badge>
          )}
        </span>
      ),
    },
    {
      key: "amount",
      header: t.refunds.columns.amount,
      numeric: true,
      cell: (r) => <span className="font-bold">{formatFcfa(r.amountFcfa)}</span>,
    },
    {
      key: "status",
      header: t.refunds.columns.status,
      cell: (r) => (
        <span className="flex flex-col gap-1">
          <Badge tone={REFUND_TONE[r.status]} icon={Undo2}>
            {t.refunds.status[r.status]}
          </Badge>
          {r.status === "requested" && limits && needsDoubleValidation(r.amountFcfa, limits.doubleValidationFcfa) && (
            <span className="text-sm text-muted">{t.refunds.needsSecond}</span>
          )}
          {r.status === "refunded" && r.refundReference && (
            <span className="font-mono text-sm break-all">{r.refundReference}</span>
          )}
        </span>
      ),
    },
    {
      key: "action",
      header: t.refunds.columns.action,
      cell: (r) => (
        <RefundActions
          eventId={id}
          refundId={r.id}
          label={r.reference}
          actions={refundActions(
            {
              status: r.status,
              amount_fcfa: r.amountFcfa,
              requested_by: r.requestedBy,
              first_approver: r.firstApprover,
            },
            context.userId,
          )}
        />
      ),
    },
  ];

  const sessionColumns: Column<FinanceSession>[] = [
    {
      key: "agent",
      header: t.cash.columns.agent,
      cell: (s) => <span className="font-bold">{s.agentName ?? t.cash.agentUnknown}</span>,
    },
    {
      key: "opened",
      header: t.cash.columns.opened,
      cell: (s) => <span className="md:whitespace-nowrap">{formatDayTime(new Date(s.openedAt))}</span>,
    },
    {
      key: "state",
      header: t.cash.columns.state,
      cell: (s) =>
        s.closedAt ? (
          <Badge tone="success" icon={CheckCircle2}>
            {t.cash.closed(formatDayTime(new Date(s.closedAt)))}
          </Badge>
        ) : (
          <Badge tone="warning" icon={Banknote}>
            {t.cash.open}
          </Badge>
        ),
    },
    {
      key: "expected",
      header: t.cash.columns.expected,
      numeric: true,
      cell: (s) =>
        s.expectedFcfa !== null
          ? formatFcfa(s.expectedFcfa)
          : canReadMoney
            ? formatFcfa(bookOf(s.id))
            : t.payments.none,
    },
    {
      key: "counted",
      header: t.cash.columns.counted,
      numeric: true,
      cell: (s) => (s.countedFcfa !== null ? formatFcfa(s.countedFcfa) : t.payments.none),
    },
    {
      key: "gap",
      header: t.cash.columns.gap,
      numeric: true,
      cell: (s) => {
        if (s.countedFcfa === null || s.expectedFcfa === null) return t.payments.none;
        const gap = s.countedFcfa - s.expectedFcfa;
        const alert = limits ? isGapAlert(gap, limits.cashGapAlertFcfa) : gap !== 0;
        return (
          <span className="flex flex-col items-end gap-1">
            <span className={alert ? "font-bold text-danger" : undefined}>{formatFcfa(gap)}</span>
            {alert && (
              <Badge tone="danger" icon={AlertTriangle}>
                {t.cash.gapAlert}
              </Badge>
            )}
          </span>
        );
      },
    },
    {
      key: "action",
      header: t.cash.columns.action,
      cell: (s) => {
        if (s.closedAt) return s.note ? <span className="text-sm text-muted">{s.note}</span> : null;
        if (s.agentId === context.userId)
          return <span className="text-sm text-muted">{t.cash.refusals.CLOTURE_PAR_AUTRE}</span>;
        return <CloseCashDialog eventId={id} sessionId={s.id} label={s.agentName ?? deskCode(s.id)} />;
      },
    },
  ];

  return (
    <StaffShell
      title={`${t.title} · ${event.name}`}
      lead={t.lead}
      back={{ href: `/staff/evenements/${id}`, label: t.back }}
    >
      <div className="flex flex-col gap-(--space-stack)">
        {canReadMoney && (
          <div className="@container">
            <ul aria-label={t.summary.label} className="grid grid-cols-2 gap-3 sm:gap-(--space-stack) @3xl:grid-cols-5">
              <StatTile
                label={t.summary.confirmed}
                value={formatFcfa(totals.confirmed)}
                icon={Wallet}
                color="var(--color-green)"
                compact
              />
              <StatTile
                label={t.summary.mobile}
                value={formatFcfa(totals.mobile)}
                icon={Smartphone}
                color="var(--color-forest)"
                compact
              />
              <StatTile
                label={t.summary.cash}
                value={formatFcfa(totals.cash)}
                icon={Banknote}
                color="var(--color-coral)"
                compact
              />
              <StatTile
                label={t.summary.toVerify}
                value={toVerify.length}
                icon={AlertTriangle}
                color="var(--color-warning)"
                compact
              />
              <StatTile
                label={t.summary.refunds}
                value={openRefunds.length}
                icon={Undo2}
                color="var(--color-ink)"
                compact
              />
            </ul>
          </div>
        )}

        <nav aria-label={t.navLabel}>
          <ul className="flex flex-wrap gap-2">{allowed.map(pill)}</ul>
        </nav>

        {view === "paiements" && (
          <section aria-labelledby="view-title" className="flex flex-col gap-3">
            <h2 id="view-title" className="sr-only">
              {t.views.paiements}
            </h2>
            {payments.length === 0 ? (
              <EmptyState title={t.payments.empty} />
            ) : (
              <>
                <Button asChild variant="secondary" size="sm" className="self-start">
                  <a href={`/api/finance/export?evenement=${id}`} download>
                    <Download aria-hidden className="size-4" />
                    {t.payments.export}
                  </a>
                </Button>
                <DataTable caption={t.payments.caption} columns={paymentColumns} rows={payments} rowKey={(p) => p.id} />
                {payments.length >= PAYMENTS_SHOWN && (
                  <p className="text-sm text-muted">{t.payments.showMore(PAYMENTS_SHOWN)}</p>
                )}
              </>
            )}
          </section>
        )}

        {view === "a-verifier" && (
          <section aria-labelledby="view-title" className="flex flex-col gap-3">
            <h2 id="view-title" className="h-sub">
              {t.verify.title}
            </h2>
            <p className="max-w-prose text-muted">{t.verify.lead}</p>
            <Button asChild variant="secondary" size="sm" className="self-start">
              <Link href={`/staff/paiements/a-verifier?evenement=${id}`}>{messages.payments.manualStaff.title}</Link>
            </Button>
            {toVerify.length === 0 ? (
              <EmptyState title={t.verify.empty} />
            ) : (
              <DataTable caption={t.verify.title} columns={verifyColumns} rows={toVerify} rowKey={(p) => p.id} />
            )}
          </section>
        )}

        {view === "remboursements" && (
          <section aria-labelledby="view-title" className="flex flex-col gap-3">
            <h2 id="view-title" className="h-sub">
              {t.refunds.title}
            </h2>
            <p className="max-w-prose text-muted">{t.refunds.lead}</p>
            {limits && (
              <p className="text-sm text-muted">
                {t.settings.doubleValidation} : {formatFcfa(limits.doubleValidationFcfa)} · {t.settings.dailyCap} :{" "}
                {formatFcfa(limits.dailyCapFcfa)}
              </p>
            )}
            {refunds.length === 0 ? (
              <EmptyState title={t.refunds.empty} />
            ) : (
              <DataTable caption={t.refunds.caption} columns={refundColumns} rows={refunds} rowKey={(r) => r.id} />
            )}
          </section>
        )}

        {view === "caisses" && (
          <section aria-labelledby="view-title" className="flex flex-col gap-3">
            <h2 id="view-title" className="h-sub">
              {t.cash.title}
            </h2>
            <p className="max-w-prose text-muted">{t.cash.lead}</p>
            {sessions.length === 0 ? (
              <EmptyState title={t.cash.empty} />
            ) : (
              <DataTable caption={t.cash.caption} columns={sessionColumns} rows={sessions} rowKey={(s) => s.id} />
            )}
          </section>
        )}

        {view === "reglages" && (
          <Card>
            <h2 className="h-sub">{t.settings.title}</h2>
            <p className="mt-1 mb-4 max-w-prose text-muted">{t.settings.lead}</p>
            {limits && (
              <SettingsForm
                eventId={id}
                organizationId={event.organizationId}
                values={limits}
                canEdit={canEditSettings}
              />
            )}
          </Card>
        )}
        {view === "reglages" && canSetMethods && (
          <Card className="flex flex-col gap-4">
            <div>
              <h2 className="h-sub">{messages.payments.manualStaff.methods.title}</h2>
              <p className="mt-1 max-w-prose text-muted">{messages.payments.manualStaff.methods.lead}</p>
              <p className="mt-1 max-w-prose text-sm text-muted">{messages.payments.manualStaff.methods.provisional}</p>
            </div>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {OPERATORS.map((operator) => {
                const saved = methods.find((method) => method.operator === operator);
                return (
                  <PaymentMethodForm
                    key={operator}
                    eventId={id}
                    operator={operator}
                    initial={
                      saved
                        ? {
                            phone: saved.phone_e164,
                            beneficiary: saved.beneficiary_name,
                            instructions: saved.instructions ?? "",
                            active: saved.active,
                          }
                        : null
                    }
                  />
                );
              })}
            </div>
          </Card>
        )}
      </div>
    </StaffShell>
  );
}
