import "server-only";
import { z } from "zod";
import type { TicketView } from "@/features/tickets/types";
import { formatPublicKeys, hashTicketToken } from "@/lib/crypto/ticket";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { AuthContext } from "@/server/auth/guards";
import { loadRegistration } from "@/server/registrations/queries";
import { acceptedPublicKeys, signTicket } from "./keys";

type Supabase = AuthContext["supabase"];

const uuid = z.uuid();

interface TicketRow {
  id: string;
  registration_id: string;
  session_id: string;
  status: TicketView["status"];
}

/** The ticket of the caller (row security: the owner and the linked parent only), or null: unknown and forbidden look the same. */
async function readTicketRow(
  supabase: Supabase,
  filter: { id: string } | { registrationId: string },
): Promise<TicketRow | null> {
  let query = supabase.from("tickets").select("id, registration_id, session_id, status");
  query = "id" in filter ? query.eq("id", filter.id) : query.eq("registration_id", filter.registrationId);
  // Several tickets can exist for one file after reissues; the live one first, then the newest.
  const { data, error } = await query.order("issued_at", { ascending: false }).limit(10);
  if (error) {
    log.error("ticket_read_failed", { reason: error.code ?? "unknown" });
    throw new Error("ticket_read_failed");
  }
  const rows = (data ?? []) as TicketRow[];
  return rows.find((r) => r.status !== "revoked") ?? rows[0] ?? null;
}

/** First token shown for a ticket: keep its SHA-256 (never the token), once. */
async function rememberFirstToken(ticketId: string, token: string): Promise<void> {
  try {
    await createSupabaseAdminClient().rpc("record_ticket_token", {
      p_ticket_id: ticketId,
      p_token_hash: await hashTicketToken(token),
    });
  } catch {
    // The hash is a trace for audits, not a condition to show the ticket.
    log.warn("ticket_hash_not_recorded", {});
  }
}

async function build(supabase: Supabase, row: TicketRow): Promise<TicketView | null> {
  const file = await loadRegistration(supabase, row.registration_id);
  if (!file) return null;
  const { data: session } = await supabase
    .from("event_sessions")
    .select("name, starts_at")
    .eq("id", row.session_id)
    .maybeSingle();
  const token = row.status === "active" ? signTicket(row.id, row.session_id) : null;
  if (token) await rememberFirstToken(row.id, token);
  return {
    ticketId: row.id,
    registrationId: row.registration_id,
    status: row.status,
    token,
    publicKeys: formatPublicKeys(acceptedPublicKeys()),
    participantName: `${file.participant.firstName} ${file.participant.lastName}`,
    categoryLabel: file.category.label,
    eventName: file.event.name,
    venue: file.event.venue,
    sessionName: session?.name ?? file.event.name,
    sessionStartsAt: session?.starts_at ?? file.event.firstSessionAt ?? new Date(0).toISOString(),
    fetchedAt: new Date().toISOString(),
  };
}

/** The ticket of a file for the page S09; null when the file has none (yet) or is not the caller's. */
export async function loadTicketOfRegistration(supabase: Supabase, registrationId: string): Promise<TicketView | null> {
  if (!uuid.safeParse(registrationId).success) return null;
  const row = await readTicketRow(supabase, { registrationId });
  return row ? build(supabase, row) : null;
}

/** `GET /api/billets/{id}`: one ticket by its id. The same 404 whether it does not exist or is not the caller's (T05). */
export async function loadTicketById(supabase: Supabase, ticketId: string): Promise<TicketView> {
  if (!uuid.safeParse(ticketId).success) throw new AppError("INTROUVABLE");
  const row = await readTicketRow(supabase, { id: ticketId });
  const view = row ? await build(supabase, row) : null;
  if (!view) throw new AppError("INTROUVABLE");
  return view;
}

export type ReissueOutcome = { ok: true; ticketId: string } | { ok: false; code: string };

/** The owner asks for a new ticket (lost phone, doubt): the old one stops working at once (RG-11); 3 a day per file. */
export async function reissueTicket(supabase: Supabase, registrationId: string): Promise<ReissueOutcome> {
  const { data, error } = await supabase.rpc("reissue_ticket", { p_registration_id: registrationId });
  if (error) {
    log.error("ticket_reissue_failed", { reason: error.code ?? "unknown" });
    throw new AppError("ERREUR_INTERNE");
  }
  const row = data?.[0];
  if (!row) throw new AppError("INTROUVABLE");
  return row.ok && row.ticket_id ? { ok: true, ticketId: row.ticket_id } : { ok: false, code: row.code };
}
