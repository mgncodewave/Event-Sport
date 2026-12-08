import { librevilleDay } from "@/lib/dates";

/** Statuses that count as a live registration on the dashboard (a file started, paid or confirmed). */
const LIVE = new Set(["pending_payment", "reserved_cash", "paid", "documents_review", "validated", "present"]);

export interface PulseRegistration {
  status: string;
  created_at: string;
}

export interface EventPulse {
  /** Live files (pending payment, cash reserved, paid, papers in review, validated, present). */
  registered: number;
  /** Files waiting for a verifier. */
  documentsReview: number;
  /** Places held for a payment at the desk. */
  reservedCash: number;
  /** Cumulative live registrations at the end of each of the last `days` Libreville days, oldest first. */
  series: { day: string; total: number }[];
}

/**
 * Figures of the dashboard for one event, from its registrations (pure, tested). The curve counts the files that are
 * live today by the day they were opened, so it ends on `registered` and never shows a file that has since lapsed.
 */
export function eventPulse(rows: PulseRegistration[], now: Date, days = 14): EventPulse {
  const live = rows.filter((row) => LIVE.has(row.status));
  const dayKeys: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) dayKeys.push(librevilleDay(new Date(now.getTime() - i * 86_400_000)));
  const series = dayKeys.map((day) => ({
    day,
    total: live.filter((row) => librevilleDay(new Date(row.created_at)) <= day).length,
  }));
  return {
    registered: live.length,
    documentsReview: rows.filter((row) => row.status === "documents_review").length,
    reservedCash: rows.filter((row) => row.status === "reserved_cash").length,
    series,
  };
}

/** Total confirmed money of an event, in whole FCFA (RG-07). */
export function collectedFcfa(
  rows: { status: string; amount_fcfa: number; received_amount_fcfa: number | null }[],
): number {
  return rows
    .filter((row) => row.status === "confirmed")
    .reduce((sum, row) => sum + (row.received_amount_fcfa ?? row.amount_fcfa), 0);
}
