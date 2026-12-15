import "server-only";
import { serverEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { isAllowedCountry, parseAllowedCodes, type E164 } from "@/lib/phone";
import { rateRules } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { smsProvider } from "@/server/sms";
import { sec_phoneChange } from "@/messages/sections/phoneChange";
import { limit } from "./mfa";

const messages = { phoneChange: sec_phoneChange } as const;

const t = messages.phoneChange;
export const STAFF_PHONE_CHANGE_DELAY = "24 hours";

function newCode(): string {
  const value = crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000;
  return String(value).padStart(6, "0");
}

async function hashCode(userId: string, purpose: string, code: string): Promise<string> {
  const data = new TextEncoder().encode(`${serverEnv().RATE_LIMIT_PEPPER}:${userId}:${purpose}:${code}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function issue(userId: string, purpose: "phone_change_old" | "phone_change_new", sendTo: E164, target: E164) {
  const code = newCode();
  const { error } = await createSupabaseAdminClient().rpc("app_otp_create", {
    p_profile_id: userId,
    p_purpose: purpose,
    p_sent_to: sendTo,
    p_target_phone: target,
    p_code_hash: await hashCode(userId, purpose, code),
  });
  if (error) throw new AppError("ERREUR_INTERNE", { cause: error });
  await smsProvider().send(sendTo, purpose === "phone_change_old" ? t.smsOld(code) : t.smsNew(code));
}

async function check(userId: string, purpose: "phone_change_old" | "phone_change_new", code: string): Promise<E164> {
  if (!/^\d{6}$/.test(code)) throw new AppError("VALIDATION", { fields: { code: "format" } });
  const { data, error } = await createSupabaseAdminClient().rpc("app_otp_verify", {
    p_profile_id: userId,
    p_purpose: purpose,
    p_code_hash: await hashCode(userId, purpose, code),
  });
  if (error) throw new AppError("ERREUR_INTERNE", { cause: error });
  if (!data) throw new AppError("VALIDATION", { fields: { code: "code_invalide" } });
  return data as E164;
}

/** Step 1: code to the CURRENT number (doc 09 §6.1: verify the old AND the new number). */
export async function startPhoneChange(userId: string, currentPhone: E164, newPhone: E164) {
  if (newPhone === currentPhone) throw new AppError("VALIDATION", { fields: { phone: "same" } });
  if (!isAllowedCountry(newPhone, parseAllowedCodes(serverEnv().SMS_ALLOWED_COUNTRY_CODES))) {
    throw new AppError("VALIDATION", { fields: { phone: "pays_non_pris_en_charge" } });
  }
  await limit(rateRules.otpResendDelay, `phone_change:${userId}`);
  await limit(rateRules.otpSendPerPhone15m, `phone_change:${userId}`);
  await issue(userId, "phone_change_old", currentPhone, newPhone);
}

/** Step 2: old number confirmed; code to the NEW number. */
export async function confirmOldPhone(userId: string, code: string) {
  const target = await check(userId, "phone_change_old", code);
  await issue(userId, "phone_change_new", target, target);
}

/**
 * Step 3: new number confirmed. Participants: applied now. Staff: applied after 24 h by the job.
 * The old number is told in both cases.
 */
export async function confirmNewPhone(userId: string, currentPhone: E164, isStaff: boolean, code: string) {
  const newPhone = await check(userId, "phone_change_new", code);
  const admin = createSupabaseAdminClient();
  const now = new Date().toISOString();
  if (isStaff) {
    const { error } = await admin.rpc("phone_change_request_create", {
      p_profile_id: userId,
      p_new_phone: newPhone,
      p_old_verified_at: now,
      p_new_verified_at: now,
      p_delay: STAFF_PHONE_CHANGE_DELAY,
    });
    if (error) throw new AppError("ERREUR_INTERNE", { cause: error });
    await smsProvider().send(currentPhone, t.smsNoticeScheduled);
    return { status: "scheduled" as const, effectiveAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString() };
  }
  const { error } = await admin.auth.admin.updateUserById(userId, { phone: newPhone.slice(1), phone_confirm: true });
  if (error) {
    log.warn("phone_change_refused", { status: error.status ?? 0 });
    throw new AppError("VALIDATION", { fields: { phone: "unavailable" } });
  }
  await smsProvider().send(currentPhone, t.smsNoticeApplied);
  return { status: "applied" as const, effectiveAt: now };
}

/** Job (cron): applies staff phone changes whose 24 h delay has passed. */
export async function applyDuePhoneChanges(): Promise<number> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("phone_change_requests_due");
  if (error) throw new AppError("ERREUR_INTERNE", { cause: error });
  let applied = 0;
  for (const request of data ?? []) {
    const { error: updateError } = await admin.auth.admin.updateUserById(request.profile_id, {
      phone: request.new_phone.slice(1),
      phone_confirm: true,
    });
    if (updateError) {
      log.error("phone_change_apply_failed", { request: request.id });
      continue;
    }
    await admin.rpc("phone_change_request_mark_applied", { p_id: request.id });
    applied++;
  }
  return applied;
}
