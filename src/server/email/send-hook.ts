import "server-only";
import { z } from "zod";
import { log } from "@/lib/log";
import { hashKey } from "@/lib/rate-limit";
import { verifyWebhook, WebhookVerificationError } from "@/lib/standard-webhooks";
import type { EmailProvider } from "./provider";
import { authLinkEmail, loginCodeEmail } from "./templates";

/**
 * Payload of the Supabase Auth "Send Email" hook. Sign-in by code sends `magiclink` for an existing account and
 * `signup` for a new one; both carry the 6-digit `token`. E3: an organizer sign-up (marked in the account metadata by
 * our own route) and a change of address get a link instead, built on `token_hash`.
 */
const payloadSchema = z.object({
  user: z
    .object({
      id: z.string(),
      email: z.string().email(),
      new_email: z.string().email().optional().catch(undefined),
      user_metadata: z.object({ signup_kind: z.string().optional() }).loose().optional().catch(undefined),
    })
    .loose(),
  email_data: z
    .object({
      token: z.string(),
      email_action_type: z.string(),
      token_hash: z.string().optional(),
      token_hash_new: z.string().optional(),
    })
    .loose(),
});

/** Our confirmation page: verifies the one-time hash, then opens the organizer space (any device, no PKCE). */
export function confirmLink(appUrl: string, tokenHash: string, type: "signup" | "email_change"): string {
  const url = new URL("/auth/confirm", appUrl);
  url.searchParams.set("token_hash", tokenHash);
  url.searchParams.set("type", type);
  url.searchParams.set("espace", "organisateur");
  return url.toString();
}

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
  if (!parsed.success) return fail(400, "invalid payload");
  const { user, email_data: data } = parsed.data;
  const action = data.email_action_type;

  const links: {
    to: string;
    kind: Parameters<typeof authLinkEmail>[1];
    hash: string;
    type: "signup" | "email_change";
  }[] = [];
  if (action === "signup" && user.user_metadata?.signup_kind === "organizer" && data.token_hash) {
    links.push({ to: user.email, kind: "signup", hash: data.token_hash, type: "signup" });
  } else if (action === "email_change" && user.new_email) {
    // Supabase sends token_hash_new to the current address and token_hash to the new one (documented quirk); both must
    // be confirmed, so each address gets one and the order does not change the outcome.
    if (data.token_hash_new)
      links.push({ to: user.email, kind: "email_change_current", hash: data.token_hash_new, type: "email_change" });
    if (data.token_hash)
      links.push({ to: user.new_email, kind: "email_change_new", hash: data.token_hash, type: "email_change" });
  }
  if (links.length > 0) {
    for (const link of links) {
      const to = normalizeEmail(link.to);
      const { id } = await deps.provider.send(
        authLinkEmail(to, link.kind, confirmLink(deps.appUrl, link.hash, link.type)),
      );
      await deps.recordSend(await hashKey(to, deps.pepper));
      log.info("email_hook_sent", { provider: deps.provider.name, id, action });
    }
    return { status: 200, body: {} };
  }

  if (!/^\d{6}$/.test(data.token)) return fail(400, "invalid payload");
  if (!LOGIN_ACTIONS.has(action)) {
    log.warn("email_hook_unsupported", { action });
    return fail(400, "unsupported email action");
  }

  const to = normalizeEmail(user.email);
  const { id } = await deps.provider.send(loginCodeEmail(to, { code: data.token, appUrl: deps.appUrl }));
  await deps.recordSend(await hashKey(to, deps.pepper));
  log.info("email_hook_sent", { provider: deps.provider.name, id, action });
  return { status: 200, body: {} };
}
