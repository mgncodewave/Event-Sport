import { connection, NextResponse } from "next/server";
import { isCronAuthorized } from "@/server/cron-auth";
import { documentsDb } from "@/server/documents/db";
import { purgeDocuments } from "@/server/documents/purge";
import { createDocumentStorage } from "@/server/documents/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

/**
 * Daily job: removes the documents whose time has come (30 days after the event, SEC-31, T36) and writes the report
 * of the run. Protected by CRON_SECRET (Bearer).
 */
export async function GET(request: Request) {
  await connection(); // never prerendered: reads secrets and request data at runtime
  if (!isCronAuthorized(request)) return new NextResponse(null, { status: 401 });
  const admin = createSupabaseAdminClient();
  const report = await purgeDocuments({ db: documentsDb(admin, admin), storage: createDocumentStorage() });
  return NextResponse.json(report, { headers: { "Cache-Control": "no-store" } });
}
