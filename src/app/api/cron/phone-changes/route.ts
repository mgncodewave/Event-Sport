import { connection, NextResponse } from "next/server";
import { isCronAuthorized } from "@/server/cron-auth";
import { log } from "@/lib/log";
import { applyDuePhoneChanges } from "@/server/auth/phone-change";

/** Hourly job: applies staff phone changes after their 24 h delay. Protected by CRON_SECRET (Bearer). */
export async function GET(request: Request) {
  await connection(); // never prerendered: reads secrets and request data at runtime
  if (!isCronAuthorized(request)) return new NextResponse(null, { status: 401 });
  const applied = await applyDuePhoneChanges();
  log.info("cron_phone_changes", { applied });
  return NextResponse.json({ applied }, { headers: { "Cache-Control": "no-store" } });
}
