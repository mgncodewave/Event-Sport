import { connection, NextResponse } from "next/server";
import { publicEnv, serverEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { parseAllowedCodes } from "@/lib/phone";
import { DatabaseRateLimiter } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isCronAuthorized } from "@/server/cron-auth";
import { emailProvider } from "@/server/email";
import { supabaseOutbox } from "@/server/notifications/db";
import { runNotifications } from "@/server/notifications/worker";
import { smsProvider } from "@/server/sms";

/**
 * Sender of SMS and e-mails (P10). Protected by CRON_SECRET (Bearer). A scheduler calls it every minute (GET or POST);
 * on the free Vercel plan the built-in cron runs once a day only, so an external scheduler is needed for prompt sending
 * (docs/EXPLOITATION.md §3).
 */
async function handle(request: Request) {
  await connection(); // never prerendered: reads secrets and request data at runtime
  if (!isCronAuthorized(request)) return new NextResponse(null, { status: 401 });
  const env = serverEnv();
  const admin = createSupabaseAdminClient();
  try {
    const summary = await runNotifications({
      db: supabaseOutbox(admin),
      sms: smsProvider(),
      email: emailProvider(),
      limiter: new DatabaseRateLimiter(admin),
      dailySmsBudget: env.SMS_DAILY_BUDGET,
      allowedCountryCodes: parseAllowedCodes(env.SMS_ALLOWED_COUNTRY_CODES),
      baseUrl: publicEnv().NEXT_PUBLIC_APP_URL,
      now: () => new Date(),
      alert: async (event) => {
        log.warn(event, { budget: env.SMS_DAILY_BUDGET });
        await admin.rpc("write_audit", { p_category: "system", p_action: `sms.${event}` });
      },
    });
    return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
  } catch {
    log.error("cron_notifications_failed", {});
    return NextResponse.json({ error: "failed" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

export const GET = handle;
export const POST = handle;
