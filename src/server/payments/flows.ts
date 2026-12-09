import "server-only";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { maskPhone, type E164 } from "@/lib/phone";
import { hashKey, rateRules, type RateLimiter } from "@/lib/rate-limit";
import type { Json } from "@/lib/supabase/database.types";
import type { DbError, PaymentsDb } from "./db";
import { ProviderError, WebhookRejection, type PaymentOperator, type PaymentProvider } from "./provider";

/** The real dependencies of the flows, for one request. */
export interface PaymentDeps {
  db: PaymentsDb;
  provider: PaymentProvider;
  limiter: RateLimiter;
  /** Pepper that hashes the payer's number before it reaches the limiter (the table holds no phone number). */
  pepper: string;
}

/** Business refusals the screen explains in words; none of them is an error of the application. */
export type PaymentRefusal =
  "DEJA_PAYE" | "STATUT_INVALIDE" | "RESERVATION_EXPIREE" | "GRATUIT" | "ECART_EN_COURS" | "INITIATION_ECHOUEE";

export type InitiateOutcome =
  | {
      ok: true;
      paymentId: string;
      amountFcfa: number;
      expiresAt: string;
      payerMasked: string;
      /** A payment already waiting for the phone: shown again, not doubled (doc 09 §8.3). */
      reused: boolean;
    }
  | { ok: false; code: PaymentRefusal };

/** Anything the database refuses on its own authority becomes a uniform error; nothing of its message leaves. */
function failFrom(error: DbError): never {
  if (error.code === "P0002") throw new AppError("INTROUVABLE");
  if (error.code === "42501") throw new AppError("NON_AUTHENTIFIE");
  if (error.code === "22023") throw new AppError("VALIDATION");
  log.error("payments_db_failed", { reason: error.code ?? "unknown" });
  throw new AppError("ERREUR_INTERNE");
}

/**
 * S07: the owner of a file asks to pay it. The amount, the file's state and the 15-minute deadline all come from the
 * database; the browser only says which file, which operator and which number (SEC-14).
 */
export async function initiatePayment(
  deps: PaymentDeps,
  input: { userId: string; registrationId: string; operator: PaymentOperator; msisdn: E164 },
): Promise<InitiateOutcome> {
  // A flood of requests towards somebody else's phone is the fraud to stop first (doc 09 §8.3): per number, then per account.
  const payerKey = await hashKey(input.msisdn, deps.pepper);
  const perPayer = await deps.limiter.consume(rateRules.paymentPerPayerHour, payerKey);
  const perAccount = await deps.limiter.consume(rateRules.paymentPerAccountDay, input.userId);
  if (!perPayer.allowed || !perAccount.allowed) throw new AppError("TROP_DE_REQUETES");

  const payerMasked = maskPhone(input.msisdn);
  const created = await deps.db.createPayment({
    registrationId: input.registrationId,
    operator: input.operator,
    payerMasked,
    provider: deps.provider.name,
  });
  if (created.error) failFrom(created.error);
  const row = created.data;
  if (!row) throw new AppError("ERREUR_INTERNE");
  if (!row.ok) return { ok: false, code: row.code as PaymentRefusal };
  if (!row.payment_id || !row.unique_reference || row.amount_fcfa === null || !row.expires_at) {
    throw new AppError("ERREUR_INTERNE");
  }
  const base = { paymentId: row.payment_id, amountFcfa: row.amount_fcfa, expiresAt: row.expires_at, payerMasked };
  if (row.code === "DEJA_EN_COURS") return { ok: true, ...base, reused: true };

  try {
    const sent = await deps.provider.initiate({
      reference: row.unique_reference,
      amountFcfa: row.amount_fcfa,
      currency: "XAF",
      msisdn: input.msisdn,
      operator: input.operator,
    });
    const recorded = await deps.db.recordInitiation({
      paymentId: row.payment_id,
      providerRef: sent.providerRef,
      failed: false,
      failureCode: null,
      raw: { provider: deps.provider.name, requested: true },
    });
    if (recorded.error) log.error("payment_initiation_not_recorded", { reason: recorded.error.code ?? "unknown" });
    return { ok: true, ...base, reused: false };
  } catch (error) {
    // The request never reached the phone: the payment is closed as failed at once so that the participant can retry.
    const code = error instanceof ProviderError ? error.code : "initiation_failed";
    await deps.db.recordInitiation({
      paymentId: row.payment_id,
      providerRef: null,
      failed: true,
      failureCode: code,
      raw: { provider: deps.provider.name, requested: false },
    });
    log.warn("payment_initiation_failed", { provider: deps.provider.name, code });
    return { ok: false, code: "INITIATION_ECHOUEE" };
  }
}

/** What the notification handler needs: the provider that verifies it and the two database calls that record it. */
export interface NotificationDeps {
  db: Pick<PaymentsDb, "applyWebhook" | "recordRejection">;
  provider: PaymentProvider;
}

export interface NotificationResult {
  /** HTTP status given back to the aggregator. */
  status: 200 | 401 | 500;
  /** Never detailed: a forger learns nothing from the answer. */
  body: { received: boolean };
}

/**
 * The aggregator's notification (doc 09 §8.2). The RAW body is verified before anything is read from it; a refusal is
 * written to the journal (bounded, with an alert at the third in ten minutes, T17); an accepted event is applied once,
 * whatever the number of times it arrives (T18).
 */
export async function handleNotification(
  deps: NotificationDeps,
  rawBody: string,
  headers: Headers,
  now?: () => number,
): Promise<NotificationResult> {
  let parsed;
  try {
    // Nothing legitimate is this big: refused before any work is done on it.
    if (rawBody.length > MAX_NOTIFICATION_BYTES) throw new WebhookRejection("malformed");
    parsed = deps.provider.verifyAndParseWebhook(rawBody, headers, now);
  } catch (error) {
    if (!(error instanceof WebhookRejection)) {
      log.error("payment_webhook_unreadable", { provider: deps.provider.name });
      return { status: 401, body: { received: false } };
    }
    const journal = await deps.db.recordRejection(deps.provider.name, error.reason);
    if (journal.data?.alert) log.warn("payment_webhook_alert", { provider: deps.provider.name, reason: error.reason });
    else log.info("payment_webhook_rejected", { provider: deps.provider.name, reason: error.reason });
    return { status: 401, body: { received: false } };
  }

  const applied = await deps.db.applyWebhook({
    provider: deps.provider.name,
    eventId: parsed.eventId,
    reference: parsed.reference,
    outcome: parsed.outcome,
    amountFcfa: parsed.amountFcfa,
    currency: parsed.currency,
    providerRef: parsed.providerRef,
    payload: parsed.payload as Json,
  });
  if (applied.error || !applied.data) {
    // Not recorded: a 5xx makes the aggregator send it again, which is exactly what we want.
    log.error("payment_webhook_not_applied", { provider: deps.provider.name, reason: applied.error?.code ?? "empty" });
    return { status: 500, body: { received: false } };
  }
  log.info("payment_webhook", { provider: deps.provider.name, decision: applied.data.decision });
  return { status: 200, body: { received: true } };
}

export interface ReconcileReport {
  checked: number;
  settled: number;
  stillPending: number;
  mismatches: number;
  errors: number;
  expired: number;
}

const POOL = 5;
const MAX_NOTIFICATION_BYTES = 16 * 1024;

/**
 * Every 10 minutes (doc 09 §8.4): asks the aggregator about the payments still waiting after 5 minutes, and about those
 * that expired in the last day, and applies what it answers with the same transitions as a notification. Then the clock
 * is applied: what is still unanswered after 15 minutes expires (RG-09). One payment failing never stops the others.
 */
export async function reconcilePayments(deps: Pick<PaymentDeps, "db" | "provider">): Promise<ReconcileReport> {
  const report: ReconcileReport = { checked: 0, settled: 0, stillPending: 0, mismatches: 0, errors: 0, expired: 0 };
  const list = await deps.db.toReconcile(100);
  if (list.error) failFrom(list.error);
  const queue = [...(list.data ?? [])];

  const worker = async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      report.checked += 1;
      try {
        const status = await deps.provider.fetchStatus({
          reference: item.unique_reference,
          providerRef: item.provider_ref,
          amountFcfa: item.amount_fcfa,
        });
        const applied = await deps.db.applyStatusCheck({
          reference: item.unique_reference,
          outcome: status.outcome,
          amountFcfa: status.amountFcfa,
          currency: status.currency,
          providerRef: status.providerRef,
          raw: status.raw as Json,
        });
        const decision = applied.data?.decision;
        if (applied.error || !decision) report.errors += 1;
        else if (decision === "still_pending") report.stillPending += 1;
        else if (decision === "mismatch") report.mismatches += 1;
        else report.settled += 1;
      } catch {
        report.errors += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(POOL, queue.length) }, worker));

  const expired = await deps.db.expirePending();
  if (expired.error) log.error("payment_expiry_failed", { reason: expired.error.code ?? "unknown" });
  else report.expired = expired.data ?? 0;
  log.info("cron_reconcile", { ...report });
  return report;
}

export type CheckNowOutcome =
  { checked: true; status: string } | { checked: false; reason: "throttled" | "not_pending"; status: string };

/**
 * "Check now" on the waiting screen: the server (not the browser) asks the aggregator about one payment of the signed-in
 * owner, at most once every 30 seconds. The answer only ever reaches the database through the same transitions.
 */
export async function checkPaymentNow(
  deps: Pick<PaymentDeps, "db" | "provider" | "limiter">,
  paymentId: string,
): Promise<CheckNowOutcome> {
  const own = await deps.db.ownPayment(paymentId);
  if (own.error) failFrom(own.error);
  const payment = own.data;
  if (!payment) throw new AppError("INTROUVABLE");
  if (payment.status !== "pending" || payment.mode !== "mobile_money") {
    return { checked: false, reason: "not_pending", status: payment.status };
  }
  const gate = await deps.limiter.consume(rateRules.paymentCheckPerPayment, payment.id);
  if (!gate.allowed) return { checked: false, reason: "throttled", status: payment.status };

  const status = await deps.provider.fetchStatus({
    reference: payment.unique_reference,
    providerRef: payment.provider_ref,
    amountFcfa: payment.amount_fcfa,
  });
  const applied = await deps.db.applyStatusCheck({
    reference: payment.unique_reference,
    outcome: status.outcome,
    amountFcfa: status.amountFcfa,
    currency: status.currency,
    providerRef: status.providerRef,
    raw: status.raw as Json,
  });
  if (applied.error) failFrom(applied.error);
  const after = await deps.db.ownPayment(paymentId);
  return { checked: true, status: after.data?.status ?? payment.status };
}
