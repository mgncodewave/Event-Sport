import { NextResponse } from "next/server";
import { publicEnv, serverEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { emailProvider } from "@/server/email";
import { handleSendEmailHook } from "@/server/email/send-hook";

/**
 * Supabase Auth "Send Email" hook endpoint (Standard Webhooks signature). Must answer within 5 s.
 * Same signing secret as the Send SMS hook (D-083): both are server-to-server calls from our own Auth server.
 */
export async function POST(request: Request) {
  const env = serverEnv();
  const admin = createSupabaseAdminClient();
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  try {
    const result = await handleSendEmailHook(
      {
        secret: env.SEND_SMS_HOOK_SECRET,
        provider: emailProvider(),
        appUrl: publicEnv().NEXT_PUBLIC_APP_URL,
        pepper: env.RATE_LIMIT_PEPPER,
        recordSend: async (emailHash) => {
          await admin.rpc("otp_send_record", { p_phone_hash: emailHash });
        },
      },
      request.headers,
      await request.text(),
    );
    return NextResponse.json(result.body, { status: result.status, headers });
  } catch {
    log.error("email_hook_failed", {});
    return NextResponse.json({ error: { http_code: 500, message: "internal error" } }, { status: 500, headers });
  }
}
