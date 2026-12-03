import { connection, NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { cleanupRegistrations } from "@/server/registrations/cleanup";

/** Hourly job: records the holds that ran out and drops stale drafts. Protected by CRON_SECRET (Bearer). */
export async function GET(request: Request) {
  await connection(); // never prerendered: reads secrets and request data at runtime
  const expected = `Bearer ${serverEnv().CRON_SECRET}`;
  const given = request.headers.get("authorization") ?? "";
  let diff = given.length ^ expected.length;
  for (let i = 0; i < Math.min(given.length, expected.length); i++)
    diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff !== 0) return new NextResponse(null, { status: 401 });
  const result = await cleanupRegistrations();
  log.info("cron_registrations", result);
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
