import { z } from "zod";
import {
  ProviderError,
  WebhookRejection,
  type InitiateInput,
  type InitiateResult,
  type ParsedWebhook,
  type PaymentProvider,
  type StatusQuery,
  type StatusResult,
} from "./provider";
import { assertSignature, signPayload } from "./signature";

/**
 * The only provider until a contract is signed (D-002). It behaves like the real cases, deterministically: the scenario
 * is chosen by the last two digits of the payer's number, so that anybody can play any case with a test phone.
 *
 *   01 success (default for any other ending)   06 the same notification three times
 *   02 declined by the payer                    07 an amount different from the expected one
 *   03 nobody answers (the payment expires)     08 a notification with a forged signature
 *   04 late: confirmed after the 15 minutes     09 slow: only the reconciliation finds it, after 6 minutes
 *   05 notification lost: only the reconciliation finds it
 *   99 the aggregator cannot be reached (the request never leaves)
 *
 * It sends real signed notifications to the application, with the same verification code as a real aggregator would meet.
 * Nothing is kept in memory between requests (serverless): the scenario is written in the provider reference.
 */
export type MockScenario =
  | "success"
  | "failed"
  | "expired"
  | "late"
  | "lost"
  | "duplicate"
  | "mismatch"
  | "bad_signature"
  | "slow"
  | "unavailable";

const SCENARIO_BY_ENDING: Record<string, MockScenario> = {
  "01": "success",
  "02": "failed",
  "03": "expired",
  "04": "late",
  "05": "lost",
  "06": "duplicate",
  "07": "mismatch",
  "08": "bad_signature",
  "09": "slow",
  "99": "unavailable",
};

const CODE_BY_SCENARIO = Object.fromEntries(
  Object.entries(SCENARIO_BY_ENDING).map(([code, name]) => [name, code]),
) as Record<MockScenario, string>;

export const MOCK_HEADERS = { timestamp: "x-mock-timestamp", signature: "x-mock-signature" } as const;

export function mockScenarioFor(msisdn: string): MockScenario {
  return SCENARIO_BY_ENDING[msisdn.slice(-2)] ?? "success";
}

/** Seconds after the request at which a "late" or "slow" payment becomes visible to a status check. */
export const MOCK_LATE_AFTER_SECONDS = 16 * 60;
export const MOCK_SLOW_AFTER_SECONDS = 6 * 60;

const notificationSchema = z.object({
  event_id: z.string().min(1).max(100),
  reference: z.string().min(1).max(40),
  status: z.enum(["SUCCESS", "FAILED"]),
  amount: z.number().int().nonnegative(),
  currency: z.string().length(3),
  provider_ref: z.string().min(1).max(100).nullable(),
});
export type MockNotification = z.infer<typeof notificationSchema>;

export interface MockDelivery {
  delayMs: number;
  notification: MockNotification;
  badSignature: boolean;
}

/** What the mock sends for each scenario at initiation. Pure, so that it can be tested without a network. */
export function planDeliveries(
  scenario: MockScenario,
  base: { reference: string; amountFcfa: number; providerRef: string },
  eventId: string,
): MockDelivery[] {
  const note = (status: "SUCCESS" | "FAILED", amount: number, id = eventId): MockNotification => ({
    event_id: id,
    reference: base.reference,
    status,
    amount,
    currency: "XAF",
    provider_ref: base.providerRef,
  });
  switch (scenario) {
    case "success":
      return [{ delayMs: 3000, notification: note("SUCCESS", base.amountFcfa), badSignature: false }];
    case "failed":
      return [{ delayMs: 2000, notification: note("FAILED", base.amountFcfa), badSignature: false }];
    case "duplicate":
      return [3000, 4000, 5000].map((delayMs) => ({
        delayMs,
        notification: note("SUCCESS", base.amountFcfa),
        badSignature: false,
      }));
    case "mismatch":
      return [
        {
          delayMs: 3000,
          notification: note("SUCCESS", Math.max(1, base.amountFcfa - 1000)),
          badSignature: false,
        },
      ];
    case "bad_signature":
      return [{ delayMs: 2000, notification: note("SUCCESS", base.amountFcfa), badSignature: true }];
    default:
      return []; // expired, late, lost, slow: no notification, the reconciliation or the clock decides
  }
}

/** A notification exactly as an aggregator would POST it: raw JSON body, timestamp, signature. */
export function buildMockWebhookRequest(input: {
  secret: string;
  webhookUrl: string;
  notification: MockNotification;
  badSignature?: boolean;
  now?: () => number;
}): Request {
  const rawBody = JSON.stringify(input.notification);
  const timestamp = Math.floor((input.now ?? Date.now)() / 1000);
  const signature = signPayload(input.badSignature ? `${input.secret}-forged` : input.secret, timestamp, rawBody);
  return new Request(input.webhookUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      [MOCK_HEADERS.timestamp]: String(timestamp),
      [MOCK_HEADERS.signature]: signature,
    },
    body: rawBody,
  });
}

export interface MockProviderDeps {
  secret: string;
  webhookUrl: string;
  /** Sends a notification to the application (in the same process: the route's own handler). */
  deliver: (request: Request) => Promise<unknown>;
  /** Runs a task after the response has left (Next.js `after`). */
  defer: (task: () => Promise<void>) => void;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  newId?: () => string;
}

export class MockProvider implements PaymentProvider {
  readonly name = "mock";
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly now: () => number;
  private readonly newId: () => string;

  constructor(private readonly deps: MockProviderDeps) {
    this.sleep = deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.now = deps.now ?? Date.now;
    this.newId = deps.newId ?? (() => crypto.randomUUID().replaceAll("-", "").slice(0, 12));
  }

  async initiate(input: InitiateInput): Promise<InitiateResult> {
    const scenario = mockScenarioFor(input.msisdn);
    if (scenario === "unavailable") throw new ProviderError("provider_unavailable");
    const providerRef = `mock-${CODE_BY_SCENARIO[scenario]}-${Math.floor(this.now() / 1000)}-${this.newId()}`;
    const deliveries = planDeliveries(
      scenario,
      { reference: input.reference, amountFcfa: input.amountFcfa, providerRef },
      `evt_${this.newId()}`,
    );
    if (deliveries.length > 0) {
      this.deps.defer(async () => {
        await Promise.all(
          deliveries.map(async (delivery) => {
            await this.sleep(delivery.delayMs);
            await this.deps.deliver(
              buildMockWebhookRequest({
                secret: this.deps.secret,
                webhookUrl: this.deps.webhookUrl,
                notification: delivery.notification,
                badSignature: delivery.badSignature,
                now: this.now,
              }),
            );
          }),
        );
      });
    }
    return { providerRef };
  }

  verifyAndParseWebhook(rawBody: string, headers: Headers, now: () => number = this.now): ParsedWebhook {
    assertSignature({
      secret: this.deps.secret,
      rawBody,
      signature: headers.get(MOCK_HEADERS.signature),
      timestamp: headers.get(MOCK_HEADERS.timestamp),
      now,
    });
    let json: unknown;
    try {
      json = JSON.parse(rawBody);
    } catch {
      throw new WebhookRejection("malformed");
    }
    const parsed = notificationSchema.safeParse(json);
    if (!parsed.success) throw new WebhookRejection("malformed");
    const note = parsed.data;
    return {
      eventId: note.event_id,
      reference: note.reference,
      outcome: note.status === "SUCCESS" ? "success" : "failed",
      amountFcfa: note.amount,
      currency: note.currency,
      providerRef: note.provider_ref,
      payload: note,
    };
  }

  async fetchStatus(query: StatusQuery): Promise<StatusResult> {
    const pending: StatusResult = {
      outcome: "pending",
      amountFcfa: null,
      currency: null,
      providerRef: query.providerRef,
      raw: { mock: true, status: "PENDING" },
    };
    const match = /^mock-(\d{2})-(\d{9,11})-[a-z0-9]+$/.exec(query.providerRef ?? "");
    if (!match) return pending;
    const scenario = SCENARIO_BY_ENDING[match[1] ?? ""] ?? "success";
    const ageSeconds = this.now() / 1000 - Number(match[2]);
    const paid = (): StatusResult => ({
      outcome: "success",
      amountFcfa: query.amountFcfa,
      currency: "XAF",
      providerRef: query.providerRef,
      raw: { mock: true, status: "SUCCESS" },
    });
    switch (scenario) {
      case "lost":
        return paid();
      case "late":
        return ageSeconds >= MOCK_LATE_AFTER_SECONDS ? paid() : pending;
      case "slow":
        return ageSeconds >= MOCK_SLOW_AFTER_SECONDS ? paid() : pending;
      case "mismatch":
        return { ...paid(), amountFcfa: Math.max(1, query.amountFcfa - 1000) };
      case "failed":
        return {
          outcome: "failed",
          amountFcfa: null,
          currency: null,
          providerRef: query.providerRef,
          raw: { mock: true, status: "FAILED" },
        };
      default:
        // success: the notification does the work; a status check that comes first finds it paid as well.
        return scenario === "success" || scenario === "duplicate" ? paid() : pending;
    }
  }
}
