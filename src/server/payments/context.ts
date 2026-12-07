import "server-only";
import { hkdfSync } from "node:crypto";
import { after } from "next/server";
import { publicEnv, serverEnv } from "@/lib/env";
import { DatabaseRateLimiter } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { AuthContext } from "@/server/auth/guards";
import { paymentsDb, type PaymentsDb } from "./db";
import { handleNotification, type NotificationDeps, type PaymentDeps } from "./flows";
import { MockProvider } from "./mock-provider";
import type { PaymentProvider } from "./provider";

/** The notification route's own address, as an aggregator would be given it. */
export const WEBHOOK_PATH = "/api/webhooks/paiement";

/** The signing secret: its own in production, derived from the activity secret (never the same bytes) elsewhere. */
export function webhookSecret(): string {
  const env = serverEnv();
  if (env.PAYMENT_WEBHOOK_SECRET) return env.PAYMENT_WEBHOOK_SECRET;
  return Buffer.from(hkdfSync("sha256", env.SESSION_ACTIVITY_SECRET, "event-sport", "payment-webhook", 32)).toString(
    "hex",
  );
}

export function webhookUrl(): string {
  return new URL(WEBHOOK_PATH, publicEnv().NEXT_PUBLIC_APP_URL).toString();
}

/** The provider chosen by configuration only (D-002): only `mock` exists until a contract is signed. */
export function paymentProvider(): PaymentProvider {
  const secret = webhookSecret();
  return new MockProvider({
    secret,
    webhookUrl: webhookUrl(),
    // The mock's notifications are real signed requests, delivered to the same handler in the same process: a call
    // through the public address would meet the deployment's own protection on a preview and prove nothing more.
    deliver: async (request) => {
      await handleNotification(notificationDeps(), await request.text(), request.headers);
    },
    defer: (task) => after(task),
  });
}

/** What the notification route needs: the service key and the provider, no user. */
export function notificationDeps(): NotificationDeps {
  const admin = createSupabaseAdminClient();
  const secret = webhookSecret();
  // Only verifies and parses here: nothing is delivered from this instance.
  const provider = new MockProvider({
    secret,
    webhookUrl: webhookUrl(),
    deliver: async () => {},
    defer: () => {},
  });
  return { db: paymentsDb(admin, admin), provider };
}

/** The dependencies of a flow run by a signed-in account. */
export function paymentDeps(context: Pick<AuthContext, "supabase">): PaymentDeps {
  const admin = createSupabaseAdminClient();
  return {
    db: paymentsDb(context.supabase, admin),
    provider: paymentProvider(),
    limiter: new DatabaseRateLimiter(admin),
    pepper: serverEnv().RATE_LIMIT_PEPPER,
  };
}

/** The dependencies of the reconciliation job (service key only). */
export function reconcileDeps(): Pick<PaymentDeps, "db" | "provider"> {
  const admin = createSupabaseAdminClient();
  return { db: paymentsDb(admin, admin), provider: paymentProvider() };
}

export type { PaymentsDb };
