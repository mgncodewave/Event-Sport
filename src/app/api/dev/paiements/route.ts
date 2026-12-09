import { connection, NextResponse } from "next/server";
import { sandboxSchema } from "@/features/payments/schemas";
import { route } from "@/lib/api/handler";
import { serverEnv } from "@/lib/env";
import { requireUser } from "@/server/auth/guards";
import { notificationDeps, paymentDeps, webhookSecret, webhookUrl } from "@/server/payments/context";
import { playSandboxScenario } from "@/server/payments/sandbox";

const handler = route({ name: "payments_sandbox", body: sandboxSchema }, async ({ body }) => {
  const context = await requireUser();
  return playSandboxScenario(paymentDeps(context).db, notificationDeps(), {
    paymentId: body.paymentId,
    scenario: body.scenario,
    secret: webhookSecret(),
    webhookUrl: webhookUrl(),
  });
});

/**
 * Sandbox of the mock provider: plays a case now for a payment of the signed-in owner. 404 in production, and whenever
 * the provider is not the mock. Local, test and the staging demo only.
 */
export async function POST(request: Request) {
  await connection();
  if (serverEnv().APP_ENV === "production" || serverEnv().PAYMENT_PROVIDER !== "mock") {
    return new NextResponse(null, { status: 404 });
  }
  return handler(request);
}
