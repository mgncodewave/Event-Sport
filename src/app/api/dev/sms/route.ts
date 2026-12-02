import { connection, NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";
import { parseGabonNational } from "@/lib/phone";
import { MockSmsProvider, smsProvider } from "@/server/sms";

/**
 * Local and test inbox of the mock SMS provider (codes are never logged). 404 in staging and production.
 * GET /api/dev/sms?phone=62000001 -> latest messages for that number.
 */
export async function GET(request: Request) {
  await connection(); // never prerendered: reads secrets and request data at runtime
  const env = serverEnv();
  const provider = smsProvider();
  if (!(env.APP_ENV === "local" || env.APP_ENV === "test") || !(provider instanceof MockSmsProvider)) {
    return new NextResponse(null, { status: 404 });
  }
  const phone = parseGabonNational(new URL(request.url).searchParams.get("phone") ?? "");
  if (!phone) return NextResponse.json({ messages: [] }, { headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(
    { messages: provider.messagesFor(phone).slice(0, 5) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
