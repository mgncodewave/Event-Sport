import type { Database } from "@/lib/supabase/database.types";

export type TicketStatus = Database["public"]["Enums"]["ticket_status"];

/**
 * What the ticket screen (S09) shows and what the phone keeps for offline display (D-098).
 * `token` is present only while the ticket is active: a pending, used or revoked ticket has nothing to present.
 */
export interface TicketView {
  ticketId: string;
  registrationId: string;
  status: TicketStatus;
  /** Signed token drawn as a QR code; null unless the ticket is active. */
  token: string | null;
  /** Public keys (`kid:key,…`) so the phone can check the signature without network. Public by nature. */
  publicKeys: string;
  participantName: string;
  categoryLabel: string;
  eventName: string;
  venue: string;
  sessionName: string;
  sessionStartsAt: string;
  /** ISO time the server produced this view: "dernière mise à jour". */
  fetchedAt: string;
}
