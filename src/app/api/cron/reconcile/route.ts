import { connection, NextResponse } from "next/server";
import { isCronAuthorized } from "@/server/cron-auth";
import { reconcileDeps } from "@/server/payments/context";
import { reconcilePayments } from "@/server/payments/flows";

/**
 * Every 10 minutes (doc 09 §8.4): asks the aggregator about the payments still waiting and applies the answers with the
 * same transitions as a notification, then expires what is past its 15 minutes (RG-09). Protected by CRON_SECRET (Bearer).
 * Vercel Cron calls with GET; `pg_cron` + `pg_net` or any scheduler may use POST (docs/DEPLOIEMENT.md).
 */
async function run(request: Request) {
  await connection();
  if (!isCronAuthorized(request)) return new NextResponse(null, { status: 401 });
  const report = await reconcilePayments(reconcileDeps());
  return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
}

export const GET = run;
export const POST = run;
