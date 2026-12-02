import { connection, NextResponse } from "next/server";
import { serverEnv } from "@/lib/env";
import { log } from "@/lib/log";
import { applyDuePhoneChanges } from "@/server/auth/phone-change";

/** Hourly job: applies staff phone changes after their 24 h delay. Protected by CRON_SECRET (Bearer). */
export async function GET(request: Request) {
  await connection(); // never prerendered: reads secrets and request data at runtime
  const expected = `Bearer ${serverEnv().CRON_SECRET}`;
  const given = request.headers.get("authorization") ?? "";
  let diff = given.length ^ expected.length;
  for (let i = 0; i < Math.min(given.length, expected.length); i++)
    diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff !== 0) return new NextResponse(null, { status: 401 });
  const applied = await applyDuePhoneChanges();
  log.info("cron_phone_changes", { applied });
  return NextResponse.json({ applied }, { headers: { "Cache-Control": "no-store" } });
}
