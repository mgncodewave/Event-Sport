import "server-only";
import type { AuthContext } from "@/server/auth/guards";
import { collectedFcfa, eventPulse, type EventPulse } from "./pulse";

type Client = AuthContext["supabase"];

/**
 * Registrations of one event (through `event_registration_rows`: status and opening time only, for the staff of the event)
 * and, for Finance, money (read through RLS). A read the caller may
 * not make returns null rather than failing the whole dashboard.
 */
export async function loadEventPulse(
  supabase: Client,
  eventId: string,
  withMoney: boolean,
  now: Date,
): Promise<{ pulse: EventPulse | null; collected: number | null }> {
  const [registrations, payments] = await Promise.all([
    supabase.rpc("event_registration_rows", { p_event_id: eventId }),
    withMoney
      ? supabase
          .from("payments")
          .select("status, amount_fcfa, received_amount_fcfa")
          .eq("event_id", eventId)
          .eq("status", "confirmed")
          .limit(5000)
      : Promise.resolve(null),
  ]);
  return {
    pulse: registrations.error ? null : eventPulse(registrations.data ?? [], now),
    collected: payments && !payments.error ? collectedFcfa(payments.data ?? []) : null,
  };
}
