import "server-only";
import { publicEnv, serverEnv } from "@/lib/env";
import { parseAllowedCodes, type E164 } from "@/lib/phone";
import { DatabaseRateLimiter } from "@/lib/rate-limit";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import type { OtpDeps } from "./otp";

/** Wires the OTP flow to Supabase: Auth for codes and sessions, service role for limits and the send log. */
export async function otpDeps(): Promise<OtpDeps> {
  const env = serverEnv();
  const admin = createSupabaseAdminClient();
  const supabase = await createSupabaseServerClient();
  return {
    limiter: new DatabaseRateLimiter(admin),
    pepper: env.RATE_LIMIT_PEPPER,
    allowedCountryCodes: parseAllowedCodes(env.SMS_ALLOWED_COUNTRY_CODES),
    sends: {
      async lastSent(phoneHash) {
        const { data, error } = await admin.rpc("otp_last_sent", { p_phone_hash: phoneHash });
        return error || !data ? null : new Date(data);
      },
      async record(phoneHash) {
        await admin.rpc("otp_send_record", { p_phone_hash: phoneHash });
      },
    },
    auth: {
      async sendCode(phone: E164) {
        const { error } = await supabase.auth.signInWithOtp({ phone, options: { channel: "sms" } });
        if (!error) return { ok: true };
        // A failing hook (budget reached, provider down) surfaces as a server error from Auth.
        return {
          ok: false,
          kind: (error.status ?? 500) >= 500 || /hook/i.test(error.code ?? "") ? "sms_unavailable" : "other",
        };
      },
      async verifyCode(phone: E164, code: string) {
        const { error } = await supabase.auth.verifyOtp({ phone, token: code, type: "sms" });
        return { ok: !error };
      },
      async sendEmailCode(email: string) {
        // shouldCreateUser: the same screen signs people in and creates accounts (neutral answer, doc 09 §6.1).
        // emailRedirectTo: when Auth sends its own message (link, no hook), the link signs the person in (/auth/confirm).
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { shouldCreateUser: true, emailRedirectTo: `${publicEnv().NEXT_PUBLIC_APP_URL}/auth/confirm` },
        });
        if (!error) return { ok: true };
        return {
          ok: false,
          kind: (error.status ?? 500) >= 500 || /hook/i.test(error.code ?? "") ? "email_unavailable" : "other",
        };
      },
      async verifyEmailCode(email: string, code: string) {
        const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
        return { ok: !error };
      },
    },
  };
}
