import { createHmac, randomBytes, randomInt } from "node:crypto";
import { expect, type APIRequestContext } from "@playwright/test";
import {
  addSelfParticipant,
  createAccount,
  createDraft,
  createOpenEvent,
  mintAccessToken,
  reservePlace,
  type Account,
  type OpenEvent,
} from "./participants";
import { E2E_CRON_SECRET, E2E_WEBHOOK_SECRET } from "./secrets";
import { adminClient } from "./staff";

/*
 * Data and calls for the payment tests (P07), all against the LOCAL stack. What a real aggregator or scheduler would do
 * is done here by hand and from outside the application: a signed notification, a reconciliation round. Time cannot be
 * waited for (15 minutes), so a payment that "started a while ago" is inserted with the service key, with the dates and
 * the provider reference the mock would have given it; everything after that goes through the application's own code.
 */

/** 8 digits as typed in the field: six random ones, then the two digits that choose the case played by the mock. */
export function payerNumber(ending: "01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "99"): string {
  return `${randomInt(100_000, 1_000_000)}${ending}`;
}

export interface HeldFile {
  event: OpenEvent;
  account: Account;
  participantId: string;
  token: string;
  registrationId: string;
  priceFcfa: number;
}

/** A person with a seat held (15 minutes) in the only category of an event: the starting point of every payment test. */
export async function holdSeat(
  options: { event?: OpenEvent; quota?: number; priceFcfa?: number; cash?: boolean } = {},
): Promise<HeldFile> {
  const priceFcfa = options.priceFcfa ?? 5000;
  const event =
    options.event ??
    (await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: options.quota ?? 5, priceFcfa }]));
  const account = await createAccount({ age: 30 });
  const participantId = await addSelfParticipant(account.id);
  const token = mintAccessToken(account.id);
  const registrationId = await createDraft(token, event.id, participantId, event.categories["Adultes"]!);
  const held = await reservePlace(token, registrationId, options.cash ?? false);
  if (held.status !== 200 || !held.body[0]?.ok) throw new Error(`seat not held: ${JSON.stringify(held.body)}`);
  return { event, account, participantId, token, registrationId, priceFcfa };
}

/** Moves the end of a hold: negative = it ran out that many minutes ago (the seat is free for others at once). */
export async function setHold(registrationId: string, minutesFromNow: number): Promise<void> {
  const { error } = await adminClient()
    .from("registrations")
    .update({ reserved_until: new Date(Date.now() + minutesFromNow * 60_000).toISOString() })
    .eq("id", registrationId);
  if (error) throw new Error(`hold not moved: ${error.message}`);
}

/**
 * A Mobile Money payment that was asked `minutesAgo` minutes ago, as the mock would have recorded it: pending, valid for
 * 15 minutes from then, with the provider reference that tells the mock which case to play when it is asked about it.
 */
export async function insertAgedPayment(input: {
  file: Pick<HeldFile, "registrationId" | "priceFcfa" | "account"> & { event: Pick<OpenEvent, "id"> };
  ending: "03" | "04" | "05" | "09";
  minutesAgo: number;
}): Promise<{ id: string; reference: string }> {
  const startedAt = Date.now() - input.minutesAgo * 60_000;
  const { data, error } = await adminClient()
    .from("payments")
    .insert({
      registration_id: input.file.registrationId,
      event_id: input.file.event.id,
      mode: "mobile_money",
      operator: "airtel",
      amount_fcfa: input.file.priceFcfa,
      provider: "mock",
      provider_ref: `mock-${input.ending}-${Math.floor(startedAt / 1000)}-e2e${randomBytes(4).toString("hex")}`,
      payer_masked: `+241 62 •• •• ${input.ending}`,
      expires_at: new Date(startedAt + 15 * 60_000).toISOString(),
      created_at: new Date(startedAt).toISOString(),
      created_by: input.file.account.id,
    })
    .select("id, unique_reference")
    .single();
  if (error || !data) throw new Error(`aged payment not inserted: ${error?.message}`);
  return { id: data.id as string, reference: data.unique_reference as string };
}

export interface ReconcileReport {
  checked: number;
  settled: number;
  stillPending: number;
  mismatches: number;
  errors: number;
  expired: number;
}

/** One round of the 10-minute job, called as the scheduler does (Bearer secret). Other tests' payments may be in it. */
export async function runReconciliation(request: APIRequestContext): Promise<ReconcileReport> {
  const response = await request.post("/api/cron/reconcile", {
    headers: { authorization: `Bearer ${E2E_CRON_SECRET}` },
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as ReconcileReport;
}

export interface Notification {
  event_id: string;
  reference: string;
  status: "SUCCESS" | "FAILED";
  amount: number;
  currency: string;
  provider_ref: string | null;
}

/** POSTs a notification to the application's public route, signed (or not) the way an aggregator would. */
export async function postNotification(
  request: APIRequestContext,
  notification: Notification | string,
  options: { secret?: string; timestamp?: number; omitSignature?: boolean } = {},
): Promise<{ status: number; body: unknown }> {
  const rawBody = typeof notification === "string" ? notification : JSON.stringify(notification);
  const timestamp = options.timestamp ?? Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", options.secret ?? E2E_WEBHOOK_SECRET)
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  const response = await request.post("/api/webhooks/paiement", {
    headers: {
      "content-type": "application/json",
      "x-mock-timestamp": String(timestamp),
      ...(options.omitSignature ? {} : { "x-mock-signature": signature }),
    },
    data: rawBody,
  });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

export function successNotification(input: {
  reference: string;
  amountFcfa: number;
  providerRef?: string | null;
  eventId?: string;
}): Notification {
  return {
    event_id: input.eventId ?? `evt_e2e_${randomBytes(6).toString("hex")}`,
    reference: input.reference,
    status: "SUCCESS",
    amount: input.amountFcfa,
    currency: "XAF",
    provider_ref: input.providerRef ?? null,
  };
}

/* ------------------------------------------------------------------ what the database says (service key) */

export interface PaymentRow {
  id: string;
  status: string;
  mode: string;
  applied: boolean;
  late: boolean;
  amount_fcfa: number;
  received_amount_fcfa: number | null;
  payer_masked: string | null;
  unique_reference: string;
  provider_ref: string | null;
  failure_code: string | null;
}

export async function paymentsOf(registrationId: string): Promise<PaymentRow[]> {
  const { data, error } = await adminClient()
    .from("payments")
    .select(
      "id, status, mode, applied, late, amount_fcfa, received_amount_fcfa, payer_masked, unique_reference, provider_ref, failure_code",
    )
    .eq("registration_id", registrationId)
    .order("created_at");
  if (error) throw new Error(`payments unreadable: ${error.message}`);
  return (data ?? []) as PaymentRow[];
}

export async function registrationStatusOf(registrationId: string): Promise<string> {
  const { data, error } = await adminClient().from("registrations").select("status").eq("id", registrationId).single();
  if (error || !data) throw new Error(`registration unreadable: ${error?.message}`);
  return data.status as string;
}

export async function receiptsOf(registrationId: string): Promise<{ number: number; amount_fcfa: number }[]> {
  const { data, error } = await adminClient()
    .from("receipts")
    .select("number, amount_fcfa")
    .eq("registration_id", registrationId);
  if (error) throw new Error(`receipts unreadable: ${error.message}`);
  return (data ?? []) as { number: number; amount_fcfa: number }[];
}

export async function refundsOf(registrationId: string) {
  const { data, error } = await adminClient()
    .from("refund_requests")
    .select("id, reason, priority, status, amount_fcfa, payment_id")
    .eq("registration_id", registrationId);
  if (error) throw new Error(`refunds unreadable: ${error.message}`);
  return data ?? [];
}

export async function webhookEventsOf(paymentId: string) {
  const { data, error } = await adminClient()
    .from("webhook_events")
    .select("event_id, decision")
    .eq("payment_id", paymentId);
  if (error) throw new Error(`webhook events unreadable: ${error.message}`);
  return data ?? [];
}

/** Notifications refused since `since`, as the audit log keeps them (T17: bounded, then one aggregated row per window). */
export async function rejectionsSince(since: Date): Promise<number> {
  const { count, error } = await adminClient()
    .from("audit_log")
    .select("id", { count: "exact", head: true })
    .eq("category", "security")
    .in("action", ["payment.webhook_rejected", "payment.webhook_rejected_flood"])
    .gte("at", since.toISOString());
  if (error) throw new Error(`audit log unreadable: ${error.message}`);
  return count ?? 0;
}
