import { NextResponse } from "next/server";
import { z } from "zod";
import { AppError, toAppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { DatabaseRateLimiter, rateRules } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { requireRecentAuthentication, requireRole } from "@/server/auth/guards";
import {
  attendanceExport,
  exportCsv,
  exportTypes,
  gateTypeOf,
  participantsExport,
  statisticsExport,
  type BuiltExport,
  type ExportType,
} from "@/server/exports/build";

const PAGE = 500;
const MAX_ROWS = 50_000;

/**
 * Exports of an event (CSV for Excel): participants (masked phones), the attendance sheet, pseudonymised statistics.
 * The columns are those the database function returns for the role: the route adds nothing. Each export is rate
 * limited, needs a recent sign-in and is written to the audit log (with an alert on a big volume) BEFORE the file leaves.
 * Documents are never exportable.
 */
export async function GET(request: Request, { params }: { params: Promise<{ type: string }> }) {
  try {
    const { type: rawType } = await params;
    const type = z.enum(exportTypes).safeParse(rawType);
    if (!type.success) throw new AppError("VALIDATION");
    const eventId = z.uuid().safeParse(new URL(request.url).searchParams.get("evenement"));
    if (!eventId.success) throw new AppError("VALIDATION");

    const roles =
      type.data === "statistiques"
        ? (["event_manager", "communication", "platform_admin"] as const)
        : (["event_manager", "platform_admin"] as const);
    const context = await requireRole(roles, { eventId: eventId.data });
    requireRecentAuthentication(context);
    const gate = await new DatabaseRateLimiter(createSupabaseAdminClient()).consume(
      rateRules.exportPerAccountHour,
      context.userId,
    );
    if (!gate.allowed) throw new AppError("TROP_DE_REQUETES");

    const built = await build(type.data, eventId.data, context.supabase);

    const logged = await context.supabase.rpc("log_export", {
      p_event_id: eventId.data,
      p_type: gateTypeOf[type.data],
      p_rows: built.rows.length,
    });
    if (logged.error) throw new AppError("ERREUR_INTERNE", { cause: logged.error });

    return new NextResponse(exportCsv(built), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${type.data}-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const appError = toAppError(error);
    if (appError.status >= 500) log.error("route_failed", { route: "exports", code: appError.code });
    return NextResponse.json(appError.toBody(), { status: appError.status, headers: { "Cache-Control": "no-store" } });
  }
}

type Db = Awaited<ReturnType<typeof requireRole>>["supabase"];

async function build(type: ExportType, eventId: string, supabase: Db): Promise<BuiltExport> {
  if (type === "presence") {
    const { data, error } = await supabase.rpc("checkin_attendance_sheet", { p_event_id: eventId });
    if (error) throw new AppError(error.code === "42501" ? "INTERDIT" : "ERREUR_INTERNE", { cause: error });
    return attendanceExport(data ?? []);
  }
  if (type === "statistiques") {
    const { data, error } = await supabase.rpc("participants_statistics", { p_event_id: eventId });
    if (error) throw new AppError(error.code === "42501" ? "INTERDIT" : "ERREUR_INTERNE", { cause: error });
    return statisticsExport(data ?? []);
  }
  const all = [];
  for (let offset = 0; all.length < MAX_ROWS; offset += PAGE) {
    const { data, error } = await supabase.rpc("participants_list", {
      p_event_id: eventId,
      p_limit: PAGE,
      p_offset: offset,
    });
    if (error) throw new AppError(error.code === "42501" ? "INTERDIT" : "ERREUR_INTERNE", { cause: error });
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return participantsExport(all);
}
