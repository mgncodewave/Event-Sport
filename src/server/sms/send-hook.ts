import "server-only";
import { z } from "zod";
import { log } from "@/lib/log";
import { isAllowedCountry, isE164, type E164 } from "@/lib/phone";
import { hashKey, type RateLimiter } from "@/lib/rate-limit";
import { verifyWebhook, WebhookVerificationError } from "@/lib/standard-webhooks";
import type { SmsProvider } from "./provider";
import { loginCodeSms } from "./templates";

/** Payload of the Supabase Auth "Send SMS" hook (checked against the Supabase docs, 2026-12-02). */
const payloadSchema = z.object({
  user: z.object({ id: z.string(), phone: z.string().optional() }).loose(),
  sms: z.object({ otp: z.string().regex(/^\d{6}$/) }).loose(),
});

export interface SendHookDeps {
  secret: string;
  provider: SmsProvider;
  limiter: RateLimiter;
  pepper: string;
  allowedCountryCodes: readonly string[];
  dailyBudget: number;
  recordSend(phoneHash: string): Promise<void>;
  alert(event: "sms_budget_half" | "sms_budget_exhausted"): Promise<void>;
}

export type HookResult =
  | { status: 200; body: Record<string, never> }
  | { status: 400 | 401 | 429 | 500; body: { error: { http_code: number; message: string } } };

const fail = (status: 400 | 401 | 429 | 500, message: string): HookResult => ({
  status,
  body: { error: { http_code: status, message } },
});

/**
 * Called by Supabase Auth each time a login code must be sent. Checks, in order: signature,
 * payload, allowed country (defence in depth), daily SMS budget (doc 09 §6.1: alert at 50 %, block at 100 %).
 * Never logs the number or the code.
 */
export async function handleSendSmsHook(deps: SendHookDeps, headers: Headers, rawBody: string): Promise<HookResult> {
  try {
    await verifyWebhook(deps.secret, headers, rawBody);
  } catch (error) {
    if (error instanceof WebhookVerificationError) {
      log.warn("sms_hook_rejected", { reason: error.message });
      return fail(401, "invalid signature");
    }
    throw error;
  }

  const parsed = payloadSchema.safeParse(JSON.parse(rawBody));
  const rawPhone = parsed.success ? parsed.data.user.phone : undefined;
  const phone = rawPhone ? (rawPhone.startsWith("+") ? rawPhone : `+${rawPhone}`) : "";
  if (!parsed.success || !isE164(phone)) return fail(400, "invalid payload");
  if (!isAllowedCountry(phone as E164, deps.allowedCountryCodes)) return fail(400, "country not allowed");

  const budget = await deps.limiter.consume(
    { name: "sms_daily_budget", limit: deps.dailyBudget, windowSeconds: 24 * 3600 },
    "all",
  );
  if (budget.remaining === Math.floor(deps.dailyBudget / 2) && budget.allowed) await deps.alert("sms_budget_half");
  if (!budget.allowed) {
    if (budget.remaining === 0) await deps.alert("sms_budget_exhausted");
    return fail(500, "sms budget exhausted");
  }

  const { id } = await deps.provider.send(phone as E164, loginCodeSms(parsed.data.sms.otp));
  await deps.recordSend(await hashKey(phone, deps.pepper));
  log.info("sms_hook_sent", { provider: deps.provider.name, id });
  return { status: 200, body: {} };
}
