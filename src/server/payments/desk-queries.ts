import "server-only";
import type { AuthContext } from "@/server/auth/guards";

type Client = AuthContext["supabase"];

export interface OpenSession {
  id: string;
  eventId: string;
  openedAt: string;
}

export interface BookLine {
  receiptNumber: number;
  paymentId: string;
  amountFcfa: number;
  collectedAt: string;
  participantLabel: string;
  deskCode: string;
}

/** The cash the signed-in agent has open right now (they read their own sessions; at most one at a time). */
export async function loadOpenSession(supabase: Client, userId: string): Promise<OpenSession | null> {
  const { data, error } = await supabase
    .from("cash_sessions")
    .select("id, event_id, opened_at")
    .eq("agent_id", userId)
    .is("closed_at", null)
    .maybeSingle();
  if (error) throw new Error(`cash_session_load_failed:${error.code}`);
  return data ? { id: data.id, eventId: data.event_id, openedAt: data.opened_at } : null;
}

/** The receipts of one session, in number order. The database lets the agent, Finance and the manager read it. */
export async function loadBook(supabase: Client, sessionId: string): Promise<BookLine[]> {
  const { data, error } = await supabase.rpc("cash_session_book", { p_session_id: sessionId });
  if (error) throw new Error(`cash_book_load_failed:${error.code}`);
  return (data ?? []).map((row) => ({
    receiptNumber: row.receipt_number,
    paymentId: row.payment_id,
    amountFcfa: row.amount_fcfa,
    collectedAt: row.collected_at,
    participantLabel: row.participant_label,
    deskCode: row.desk_code,
  }));
}
