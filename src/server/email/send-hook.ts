import "server-only";
import { z } from "zod";
import { log } from "@/lib/log";
import { hashKey } from "@/lib/rate-limit";
import { verifyWebhook, WebhookVerificationError } from "@/lib/standard-webhooks";
import type { EmailProvider } from "./provider";
import { loginCodeEmail } from "./templates";

/**
 * Payload of the Supabase Auth "Send Email" hook. Sign-in by code sends `magiclink` for an existing account and
 * `signup` for a new one (enable_confirmations is off); both carry the 6-digit `token`.
 */
const payloadSchema = z.object({
  user: z.object({ id: z.string(), email: z.string().email() }).loose(),
  email_data: z.object({ token: z.string(), email_action_type: z.string() }).loose(),
});

const LOGIN_ACTIONS = new Set(["magiclink", "signup", "email"]);

export interface SendEmailHookDeps {
  secret: string;
  provider: EmailProvider;
  appUrl: string;
  pepper: string;
  recordSend(emailHash: string): Promise<void>;
}

export type EmailHookResult =
  | { status: 200; body: Record<string, never> }
  | { status: 400 | 401 | 500; body: { error: { http_code: number; message: string } } };

const fail = (status: 400 | 401 | 500, message: string): EmailHookResult => ({
  status,
  body: { error: { http_code: status, message } },
});

/** Normalized address used as the rate-limit and send-log key (same rule in the OTP flow). */
export const normalizeEmail = (address: string) => address.trim().toLowerCase();

/**
 * Called by Supabase Auth each time a sign-in code must go out by e-mail. Checks the signature and the payload, then
 * sends the designed e-mail. Only the sign-in code is handled: other e-mails (invitation, recovery link, address
 * change) are not used by the platform and are refused. Never logs the address or the code.
 */
export async function handleSendEmailHook(
  deps: SendEmailHookDeps,
  headers: Headers,
  rawBody: string,
): Promise<EmailHookResult> {
  try {
    await verifyWebhook(deps.secret, headers, rawBody);
  } catch (error) {
    if (error instanceof WebhookVerificationError) {
      log.warn("email_hook_rejected", { reason: error.message });
      return fail(401, "invalid signature");
    }
    throw error;
  }

  const parsed = payloadSchema.safeParse(JSON.parse(rawBody));
  if (!parsed.success || !/^\d{6}$/.test(parsed.data.email_data.token)) return fail(400, "invalid payload");
  const action = parsed.data.email_data.email_action_type;
  if (!LOGIN_ACTIONS.has(action)) {
    log.warn("email_hook_unsupported", { action });
    return fail(400, "unsupported email action");
  }

  const to = normalizeEmail(parsed.data.user.email);
  const { id } = await deps.provider.send(
    loginCodeEmail(to, { code: parsed.data.email_data.token, appUrl: deps.appUrl }),
  );
  await deps.recordSend(await hashKey(to, deps.pepper));
  log.info("email_hook_sent", { provider: deps.provider.name, id, action });
  return { status: 200, body: {} };
}
