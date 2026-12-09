import "server-only";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { isAllowedCountry, type E164 } from "@/lib/phone";
import { hashKey, rateRules, type RateLimiter, type RateRule } from "@/lib/rate-limit";

/** What the OTP flow needs from Supabase Auth (narrow, so tests can fake it). */
export interface OtpAuth {
  /** Asks Supabase Auth to create a code and send it (through the Send SMS hook). */
  sendCode(phone: E164): Promise<{ ok: true } | { ok: false; kind: "sms_unavailable" | "other" }>;
  /** Verifies the code and opens the session (cookies). */
  verifyCode(phone: E164, code: string): Promise<{ ok: boolean }>;
  /** Same by e-mail: Supabase Auth creates the code and sends it through the Send Email hook. */
  sendEmailCode(email: string): Promise<{ ok: true } | { ok: false; kind: "email_unavailable" | "other" }>;
  verifyEmailCode(email: string, code: string): Promise<{ ok: boolean }>;
}

/**
 * Last send time per hashed number. Recorded here as soon as Auth accepts the request (and again by the Send SMS/e-mail
 * hooks): Auth does not call the hooks for its test numbers, and without a record their code was always refused.
 */
export interface OtpSendLog {
  lastSent(phoneHash: string): Promise<Date | null>;
  record(phoneHash: string): Promise<void>;
}

export interface OtpDeps {
  limiter: RateLimiter;
  auth: OtpAuth;
  sends: OtpSendLog;
  now?: () => number;
  pepper: string;
  allowedCountryCodes: readonly string[];
}

export const RESEND_AFTER_SECONDS = 60;
/** Code validity (doc 09 §6.1), enforced here whatever the Auth server setting. */
export const CODE_VALIDITY_SECONDS = 10 * 60;

async function enforce(deps: OtpDeps, rule: RateRule, key: string) {
  const decision = await deps.limiter.consume(rule, key);
  if (!decision.allowed) {
    log.warn("rate_limited", { rule: rule.name, retry_after: decision.retryAfterSeconds });
    throw new AppError("TROP_DE_REQUETES", { fields: { retryAfterSeconds: String(decision.retryAfterSeconds) } });
  }
}

/**
 * S04 step 1 (doc 09 §6.1). Neutral answer: the same response whether or not the number has an account.
 * Limits in this order: IP 20/h, 60 s between sends, 3 / 15 min, 10 / 24 h per number.
 */
export async function requestLoginCode(deps: OtpDeps, input: { phone: E164; ip: string }) {
  if (!isAllowedCountry(input.phone, deps.allowedCountryCodes)) {
    throw new AppError("VALIDATION", { fields: { phone: "pays_non_pris_en_charge" } });
  }
  const phoneKey = await hashKey(input.phone, deps.pepper);
  const ipKey = await hashKey(input.ip, deps.pepper);
  await enforce(deps, rateRules.otpSendPerIpHour, ipKey);
  await enforce(deps, rateRules.otpResendDelay, phoneKey);
  await enforce(deps, rateRules.otpSendPerPhone15m, phoneKey);
  await enforce(deps, rateRules.otpSendPerPhone24h, phoneKey);

  const result = await deps.auth.sendCode(input.phone);
  if (!result.ok) {
    log.error("otp_send_failed", { kind: result.kind });
    throw new AppError(result.kind === "sms_unavailable" ? "SERVICE_INDISPONIBLE" : "ERREUR_INTERNE");
  }
  await deps.sends.record(phoneKey);
  return { sent: true as const, resendAfterSeconds: RESEND_AFTER_SECONDS };
}

/**
 * Sign-in code by e-mail (same rules as by SMS, doc 09 §6.1): neutral answer whether or not the address has an
 * account; IP 20/h, 60 s between sends, 3 / 15 min and 10 / 24 h per address. The address is normalized first.
 */
export async function requestEmailLoginCode(deps: OtpDeps, input: { email: string; ip: string }) {
  const email = input.email.trim().toLowerCase();
  const emailKey = await hashKey(email, deps.pepper);
  const ipKey = await hashKey(input.ip, deps.pepper);
  await enforce(deps, rateRules.otpSendPerIpHour, ipKey);
  await enforce(deps, rateRules.otpResendDelay, emailKey);
  await enforce(deps, rateRules.otpSendPerPhone15m, emailKey);
  await enforce(deps, rateRules.otpSendPerPhone24h, emailKey);

  const result = await deps.auth.sendEmailCode(email);
  if (!result.ok) {
    log.error("otp_email_send_failed", { kind: result.kind });
    throw new AppError(result.kind === "email_unavailable" ? "SERVICE_INDISPONIBLE" : "ERREUR_INTERNE");
  }
  await deps.sends.record(emailKey);
  return { sent: true as const, resendAfterSeconds: RESEND_AFTER_SECONDS };
}

/** Step 2 by e-mail: 5 attempts per address per 15 minutes, one answer for wrong, expired and reused codes. */
export async function verifyEmailLoginCode(deps: OtpDeps, input: { email: string; code: string }) {
  if (!/^\d{6}$/.test(input.code)) throw new AppError("VALIDATION", { fields: { code: "format" } });
  const email = input.email.trim().toLowerCase();
  const emailKey = await hashKey(email, deps.pepper);
  await enforce(deps, rateRules.otpVerifyPerPhone, emailKey);
  const sentAt = await deps.sends.lastSent(emailKey);
  const now = (deps.now ?? Date.now)();
  if (!sentAt || now - sentAt.getTime() > CODE_VALIDITY_SECONDS * 1000) {
    throw new AppError("VALIDATION", { fields: { code: "code_invalide" } });
  }
  const result = await deps.auth.verifyEmailCode(email, input.code);
  if (!result.ok) throw new AppError("VALIDATION", { fields: { code: "code_invalide" } });
  return { verified: true as const };
}

/** S04 step 2. 5 attempts per number per 15 minutes; wrong, expired and reused codes get the same answer (T01). */
export async function verifyLoginCode(deps: OtpDeps, input: { phone: E164; code: string }) {
  if (!/^\d{6}$/.test(input.code)) throw new AppError("VALIDATION", { fields: { code: "format" } });
  const phoneKey = await hashKey(input.phone, deps.pepper);
  await enforce(deps, rateRules.otpVerifyPerPhone, phoneKey);
  const sentAt = await deps.sends.lastSent(phoneKey);
  const now = (deps.now ?? Date.now)();
  if (!sentAt || now - sentAt.getTime() > CODE_VALIDITY_SECONDS * 1000) {
    throw new AppError("VALIDATION", { fields: { code: "code_invalide" } });
  }
  const result = await deps.auth.verifyCode(input.phone, input.code);
  if (!result.ok) throw new AppError("VALIDATION", { fields: { code: "code_invalide" } });
  return { verified: true as const };
}
