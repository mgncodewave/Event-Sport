import "server-only";
import { AppError } from "@/lib/errors";
import type { SANDBOX_SCENARIOS } from "@/features/payments/schemas";
import type { PaymentsDb } from "./db";
import { handleNotification, type NotificationDeps } from "./flows";
import { buildMockWebhookRequest, type MockNotification } from "./mock-provider";

export type SandboxScenario = (typeof SANDBOX_SCENARIOS)[number];

/**
 * Sandbox panel of the waiting screen (mock provider only, refused in production by the route): plays one case NOW for a
 * payment of the signed-in owner, as a signed notification through the very same handler as a real one. It proves
 * nothing a notification would not: the verification, the amount check and the idempotence are all still in the way.
 */
export async function playSandboxScenario(
  owner: Pick<PaymentsDb, "ownPayment">,
  deps: NotificationDeps,
  input: { paymentId: string; scenario: SandboxScenario; secret: string; webhookUrl: string; now?: () => number },
): Promise<{ delivered: number; statuses: number[] }> {
  const own = await owner.ownPayment(input.paymentId);
  if (own.error || !own.data) throw new AppError("INTROUVABLE");
  const payment = own.data;
  if (payment.mode !== "mobile_money" || payment.status !== "pending") throw new AppError("CONFLIT");

  const base: MockNotification = {
    event_id: `evt_sandbox_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`,
    reference: payment.unique_reference,
    status: "SUCCESS",
    amount: payment.amount_fcfa,
    currency: "XAF",
    provider_ref: payment.provider_ref,
  };
  const notifications: { notification: MockNotification; badSignature: boolean }[] = (() => {
    switch (input.scenario) {
      case "failed":
        return [{ notification: { ...base, status: "FAILED" }, badSignature: false }];
      case "mismatch":
        return [{ notification: { ...base, amount: Math.max(1, payment.amount_fcfa - 1000) }, badSignature: false }];
      case "duplicate":
        return [0, 1, 2].map(() => ({ notification: base, badSignature: false }));
      case "bad_signature":
        return [{ notification: base, badSignature: true }];
      default:
        return [{ notification: base, badSignature: false }];
    }
  })();

  const statuses: number[] = [];
  for (const item of notifications) {
    const request = buildMockWebhookRequest({
      secret: input.secret,
      webhookUrl: input.webhookUrl,
      notification: item.notification,
      badSignature: item.badSignature,
      now: input.now,
    });
    const result = await handleNotification(deps, await request.text(), request.headers, input.now);
    statuses.push(result.status);
  }
  return { delivered: notifications.length, statuses };
}
