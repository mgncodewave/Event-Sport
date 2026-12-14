import { NextResponse } from "next/server";
import { z } from "zod";
import { toCsv } from "@/features/payments/csv";
import { AppError, toAppError } from "@/lib/errors";
import { formatDayTime } from "@/lib/dates";
import { log } from "@/lib/log";
import { DatabaseRateLimiter, rateRules } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { requireRecentAuthentication, requireRole } from "@/server/auth/guards";

const PAGE = 1000;
const MAX_ROWS = 50_000;

const MODES = { mobile_money: "Mobile Money", cash: "Espèces", free: "Gratuit", manual: "Transfert vérifié" } as const;
const OPERATORS = { airtel: "Airtel Money", moov: "Moov Money" } as const;
const STATUSES = {
  pending: "En attente",
  confirmed: "Confirmé",
  failed: "Échoué",
  expired: "Échu",
  mismatch: "Écart de montant",
  awaiting_payment: "Transfert attendu",
  declared: "Déclaré, à vérifier",
  needs_info: "Complément demandé",
  rejected: "Refusé",
} as const;

/**
 * Export of one event's payments for Finance (CSV for Excel). The right to read is the one row security gives
 * Finance; the export itself is rate limited, needs a recent sign-in, and is written to the audit log BEFORE the file
 * leaves. No phone number is in it (only the masked one the payment keeps).
 */
export async function GET(request: Request) {
  try {
    const eventId = z.uuid().safeParse(new URL(request.url).searchParams.get("evenement"));
    if (!eventId.success) throw new AppError("VALIDATION");
    const context = await requireRole(["finance"], { eventId: eventId.data });
    requireRecentAuthentication(context);
    const gate = await new DatabaseRateLimiter(createSupabaseAdminClient()).consume(
      rateRules.exportPerAccountHour,
      context.userId,
    );
    if (!gate.allowed) throw new AppError("TROP_DE_REQUETES");

    // Receipt numbers, by payment (a join would need the table relations the hand-written types do not carry).
    const numbers = new Map<string, number>();
    for (let from = 0; numbers.size < MAX_ROWS; from += PAGE) {
      const { data, error } = await context.supabase
        .from("receipts")
        .select("payment_id, number")
        .eq("event_id", eventId.data)
        .order("number", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw new AppError("ERREUR_INTERNE", { cause: error });
      for (const row of data ?? []) numbers.set(row.payment_id, row.number);
      if (!data || data.length < PAGE) break;
    }

    const lines: (string | number | boolean | null)[][] = [];
    for (let from = 0; lines.length < MAX_ROWS; from += PAGE) {
      const { data, error } = await context.supabase
        .from("payments")
        .select(
          "id, created_at, unique_reference, provider_ref, mode, operator, payer_masked, amount_fcfa, received_amount_fcfa, status, late, applied, confirmed_at",
        )
        .eq("event_id", eventId.data)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw new AppError("ERREUR_INTERNE", { cause: error });
      for (const row of data ?? []) {
        lines.push([
          formatDayTime(new Date(row.created_at)),
          numbers.get(row.id) ?? null,
          row.unique_reference,
          row.provider_ref,
          MODES[row.mode],
          row.operator ? OPERATORS[row.operator] : null,
          row.payer_masked,
          row.amount_fcfa,
          row.received_amount_fcfa,
          STATUSES[row.status],
          row.late ? "oui" : "non",
          row.applied ? "oui" : "non",
          row.confirmed_at ? formatDayTime(new Date(row.confirmed_at)) : null,
        ]);
      }
      if (!data || data.length < PAGE) break;
    }

    const logged = await context.supabase.rpc("log_payments_export", {
      p_event_id: eventId.data,
      p_rows: lines.length,
    });
    if (logged.error) throw new AppError("ERREUR_INTERNE", { cause: logged.error });

    const csv = toCsv(
      [
        "Date",
        "Reçu n°",
        "Référence",
        "Référence opérateur",
        "Mode",
        "Opérateur",
        "Payeur (masqué)",
        "Montant FCFA",
        "Montant reçu FCFA",
        "Statut",
        "Tardif",
        "Dossier crédité",
        "Confirmé le",
      ],
      lines,
    );
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="paiements-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const appError = toAppError(error);
    if (appError.status >= 500) log.error("route_failed", { route: "payments_export", code: appError.code });
    return NextResponse.json(appError.toBody(), { status: appError.status, headers: { "Cache-Control": "no-store" } });
  }
}
