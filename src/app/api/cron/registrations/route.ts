import { connection, NextResponse } from "next/server";
import { isCronAuthorized } from "@/server/cron-auth";
import { log } from "@/lib/log";
import { cleanupRegistrations } from "@/server/registrations/cleanup";

/** Hourly job: records the holds that ran out and drops stale drafts. Protected by CRON_SECRET (Bearer). */
export async function GET(request: Request) {
  await connection(); // never prerendered: reads secrets and request data at runtime
  if (!isCronAuthorized(request)) return new NextResponse(null, { status: 401 });
  const result = await cleanupRegistrations();
  log.info("cron_registrations", result);
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
