import type { E164 } from "@/lib/phone";

/**
 * Mobile Money behind an interface (D-002, P07): no aggregator is chosen and no merchant account exists, so everything is
 * built against this contract and its `mock` implementation. A real adapter is added later without touching the callers
 * (routes, reconciliation, screens). Nothing in this file knows the specification of any real provider.
 */

export type PaymentOperator = "airtel" | "moov";

export interface InitiateInput {
  /** Our unique reference: the only link between the aggregator's world and ours. */
  reference: string;
  /** Integer FCFA (RG-07). Read from the database by the caller, never from the browser. */
  amountFcfa: number;
  currency: "XAF";
  /** The number that will receive the request on its phone. Never logged, never stored. */
  msisdn: E164;
  operator: PaymentOperator;
}

export interface InitiateResult {
  /** The aggregator's own identifier for the request. */
  providerRef: string;
}

/** A notification once its signature, its timestamp and its shape have been checked. */
export interface ParsedWebhook {
  /** Unique per notification at the aggregator: the key of idempotence (T18). */
  eventId: string;
  reference: string;
  outcome: "success" | "failed";
  amountFcfa: number;
  currency: string;
  providerRef: string | null;
  /** What is kept in `webhook_events.payload`: the notification as received, never a phone number. */
  payload: Record<string, unknown>;
}

export type StatusOutcome = "success" | "failed" | "pending";

export interface StatusResult {
  outcome: StatusOutcome;
  /** What the aggregator says it received; null while it has not (pending). */
  amountFcfa: number | null;
  currency: string | null;
  providerRef: string | null;
  raw: Record<string, unknown>;
}

export interface StatusQuery {
  reference: string;
  providerRef: string | null;
  /** Hint for providers that need it; a real adapter reads the aggregator's own record instead. */
  amountFcfa: number;
}

export interface PaymentProvider {
  readonly name: string;
  /** Asks the aggregator to send a validation request to the payer's phone. Throws `ProviderError` when it cannot. */
  initiate(input: InitiateInput): Promise<InitiateResult>;
  /**
   * Checks the signature (constant time), the timestamp (5 minutes) and the shape of a notification, from the RAW body.
   * Throws `WebhookRejection` with a reason from the closed list below. Nothing is read from the body before that.
   */
  verifyAndParseWebhook(rawBody: string, headers: Headers, now?: () => number): ParsedWebhook;
  /** Used by the reconciliation: what the aggregator says about a payment that is still waiting. */
  fetchStatus(query: StatusQuery): Promise<StatusResult>;
}

/** The reasons stored by the database for a refused notification (closed list, see `record_webhook_rejection`). */
export type WebhookRejectionReason =
  "signature_missing" | "signature_invalid" | "timestamp_stale" | "timestamp_invalid" | "malformed";

export class WebhookRejection extends Error {
  constructor(public readonly reason: WebhookRejectionReason) {
    super(`webhook rejected: ${reason}`);
    this.name = "WebhookRejection";
  }
}

/** The aggregator refused or did not answer: the request never reached the phone, so the participant may retry at once. */
export class ProviderError extends Error {
  constructor(
    public readonly code: string,
    options?: { cause?: unknown },
  ) {
    super(`payment provider error: ${code}`, options);
    this.name = "ProviderError";
  }
}
