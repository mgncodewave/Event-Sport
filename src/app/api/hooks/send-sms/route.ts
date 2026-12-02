import { NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { parseAllowedCodes } from "@/lib/phone";
import { DatabaseRateLimiter } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { smsProvider } from "@/server/sms";
import { handleSendSmsHook } from "@/server/sms/send-hook";

/** Supabase Auth "Send SMS" hook endpoint (Standard Webhooks signature). Must answer within 5 s. */
export async function POST(request: Request) {
  const env = serverEnv();
  const admin = createSupabaseAdminClient();
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  try {
    const result = await handleSendSmsHook(
      {
        secret: env.SEND_SMS_HOOK_SECRET,
        provider: smsProvider(),
        limiter: new DatabaseRateLimiter(admin),
        pepper: env.RATE_LIMIT_PEPPER,
        allowedCountryCodes: parseAllowedCodes(env.SMS_ALLOWED_COUNTRY_CODES),
        dailyBudget: env.SMS_DAILY_BUDGET,
        recordSend: async (phoneHash) => {
          await admin.rpc("otp_send_record", { p_phone_hash: phoneHash });
        },
        alert: async (event) => {
          log.warn(event, { budget: env.SMS_DAILY_BUDGET });
          await admin.rpc("write_audit", { p_category: "system", p_action: `sms.${event}` });
        },
      },
      request.headers,
      await request.text(),
    );
    return NextResponse.json(result.body, { status: result.status, headers });
  } catch {
    log.error("sms_hook_failed", {});
    return NextResponse.json({ error: { http_code: 500, message: "internal error" } }, { status: 500, headers });
  }
}
