import "server-only";
import { DEFAULT_LIMITS } from "@/features/payments/finance-rules";
import type { AuthContext } from "@/server/auth/guards";
import { loadTeam } from "@/server/events/queries";

type Client = AuthContext["supabase"];

/** Most recent payments shown on screen: the lists are for deciding, the export is for counting. */
export const PAYMENTS_SHOWN = 300;

export interface FinancePayment {
  id: string;
  registrationId: string;
  mode: "mobile_money" | "cash" | "free";
  operator: "airtel" | "moov" | null;
  amountFcfa: number;
  receivedFcfa: number | null;
  status: "pending" | "confirmed" | "failed" | "expired" | "mismatch";
  late: boolean;
  applied: boolean;
  expiresAt: string | null;
  createdAt: string;
  payerMasked: string | null;
  reference: string;
  receiptNumber: number | null;
  cashSessionId: string | null;
}

export interface FinanceRefund {
  id: string;
  paymentId: string;
  reference: string;
  reason:
    | "late_no_seat"
    | "double_payment"
    | "registration_closed"
    | "amount_mismatch"
    | "event_cancelled"
    | "medical"
    | "error"
    | "other";
  amountFcfa: number;
  status: "requested" | "awaiting_second" | "approved" | "rejected" | "refunded";
  priority: boolean;
  note: string | null;
  requestedBy: string | null;
  firstApprover: string | null;
  createdAt: string;
  refundReference: string | null;
}

export interface FinanceSession {
  id: string;
  agentId: string;
  agentName: string | null;
  openedAt: string;
  closedAt: string | null;
  expectedFcfa: number | null;
  countedFcfa: number | null;
  note: string | null;
}

export interface FinanceLimits {
  doubleValidationFcfa: number;
  dailyCapFcfa: number;
  cashGapAlertFcfa: number;
}

export interface OnlinePayment {
  id: string;
  createdAt: string;
  reference: string;
  operator: string | null;
  amountFcfa: number;
  status: FinancePayment["status"];
  payerMasked: string | null;
  receiptNumber: number | null;
}

/** Mobile Money payments of one event for its manager (definer function: the payer is already masked). */
export async function loadOnlinePayments(supabase: Client, eventId: string): Promise<OnlinePayment[]> {
  const { data, error } = await supabase.rpc("event_online_payments", { p_event_id: eventId });
  if (error) throw new Error(`online_payments_failed:${error.code}`);
  return (data ?? []).map((row) => ({
    id: row.id,
    createdAt: row.created_at,
    reference: row.unique_reference,
    operator: row.operator,
    amountFcfa: row.amount_fcfa,
    status: row.status,
    payerMasked: row.payer_masked,
    receiptNumber: row.receipt_number,
  }));
}

/** Payments and refunds of one event, through the caller's rights (Finance only: the event's manager gets nothing here). */
export async function loadFinanceMoney(supabase: Client, eventId: string) {
  const [payments, receipts, refunds] = await Promise.all([
    supabase
      .from("payments")
      .select(
        "id, registration_id, mode, operator, amount_fcfa, received_amount_fcfa, status, late, applied, expires_at, created_at, payer_masked, unique_reference, cash_session_id",
      )
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(PAYMENTS_SHOWN),
    supabase.from("receipts").select("payment_id, number").eq("event_id", eventId).limit(2000),
    supabase
      .from("refund_requests")
      .select(
        "id, payment_id, reason, amount_fcfa, status, priority, note, requested_by, first_approver, created_at, refund_reference",
      )
      .eq("event_id", eventId)
      .order("created_at", { ascending: false })
      .limit(300),
  ]);
  for (const result of [payments, receipts, refunds]) {
    if (result.error) throw new Error(`finance_load_failed:${result.error.code}`);
  }
  const numbers = new Map((receipts.data ?? []).map((row) => [row.payment_id, row.number]));
  const referenceOf = new Map((payments.data ?? []).map((row) => [row.id, row.unique_reference]));
  return {
    payments: (payments.data ?? []).map((row): FinancePayment => ({
      id: row.id,
      registrationId: row.registration_id,
      mode: row.mode,
      operator: row.operator,
      amountFcfa: row.amount_fcfa,
      receivedFcfa: row.received_amount_fcfa,
      status: row.status,
      late: row.late,
      applied: row.applied,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      payerMasked: row.payer_masked,
      reference: row.unique_reference,
      receiptNumber: numbers.get(row.id) ?? null,
      cashSessionId: row.cash_session_id,
    })),
    refunds: (refunds.data ?? []).map((row): FinanceRefund => ({
      id: row.id,
      paymentId: row.payment_id,
      reference: referenceOf.get(row.payment_id) ?? "",
      reason: row.reason,
      amountFcfa: row.amount_fcfa,
      status: row.status,
      priority: row.priority,
      note: row.note,
      requestedBy: row.requested_by,
      firstApprover: row.first_approver,
      createdAt: row.created_at,
      refundReference: row.refund_reference,
    })),
  };
}

/** The desk cash of one event (Finance and the event's manager read them), with the agents' names when the team is readable. */
export async function loadCashSessions(supabase: Client, eventId: string): Promise<FinanceSession[]> {
  const { data, error } = await supabase
    .from("cash_sessions")
    .select("id, agent_id, opened_at, closed_at, expected_fcfa, counted_fcfa, note")
    .eq("event_id", eventId)
    .order("opened_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(`cash_sessions_load_failed:${error.code}`);
  const names = new Map<string, string>();
  try {
    for (const member of await loadTeam(supabase, eventId)) {
      const name = [member.firstName, member.lastName].filter(Boolean).join(" ");
      if (name) names.set(member.memberId, name);
    }
  } catch {
    /* names are a convenience: the sessions are shown without them */
  }
  return (data ?? []).map((row) => ({
    id: row.id,
    agentId: row.agent_id,
    agentName: names.get(row.agent_id) ?? null,
    openedAt: row.opened_at,
    closedAt: row.closed_at,
    expectedFcfa: row.expected_fcfa,
    countedFcfa: row.counted_fcfa,
    note: row.note,
  }));
}

/** The organization's limits as the database applies them (its own defaults while nothing is set). */
export async function loadLimits(supabase: Client, organizationId: string): Promise<FinanceLimits> {
  const { data, error } = await supabase
    .from("payment_settings")
    .select("refund_double_validation_fcfa, refund_daily_cap_fcfa, cash_gap_alert_fcfa")
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw new Error(`settings_load_failed:${error.code}`);
  return data
    ? {
        doubleValidationFcfa: data.refund_double_validation_fcfa,
        dailyCapFcfa: data.refund_daily_cap_fcfa,
        cashGapAlertFcfa: data.cash_gap_alert_fcfa,
      }
    : { ...DEFAULT_LIMITS };
}
