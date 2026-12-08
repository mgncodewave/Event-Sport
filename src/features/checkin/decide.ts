import { parsePublicKeys, verifyTicketToken } from "@/lib/crypto/ticket";
import type { Manifest, ManifestTicket } from "./types";

/**
 * The decision at the door, with no network (S21, RG-12). The order is fixed (doc 02 §8.2):
 * signature, then in the list, then not revoked, then not already used, then the right session.
 * A minor whose file lacks the consent, or a file not validated yet, is "waiting": never an automatic entry.
 */
export type DoorVerdict =
  | { verdict: "accepted"; ticket: ManifestTicket }
  | { verdict: "waiting"; ticket: ManifestTicket; why: "not_validated" | "consent_missing" }
  | { verdict: "already_used"; ticket: ManifestTicket; at: string; gate: string | null }
  | { verdict: "wrong_session"; ticket: ManifestTicket }
  | { verdict: "revoked"; ticketId: string }
  | { verdict: "not_in_list"; ticketId: string; sessionId: string }
  | { verdict: "invalid"; why: "malformed" | "unsupported_version" | "unknown_kid" | "bad_signature" };

export interface DoorIndex {
  byId: Map<string, ManifestTicket>;
  revoked: Set<string>;
  keys: Map<string, Uint8Array>;
}

export function buildIndex(manifest: Manifest): DoorIndex {
  return {
    byId: new Map(manifest.tickets.map((t) => [t.id, t])),
    revoked: new Set(manifest.revoked),
    keys: parsePublicKeys(manifest.public_keys),
  };
}

/** `used` holds the passes recorded on this phone and not yet confirmed: they count as used at once. */
export function decide(
  token: string,
  index: DoorIndex,
  used: ReadonlyMap<string, { at: string; gate: string }>,
  currentSessionId: string,
): DoorVerdict {
  const checked = verifyTicketToken(token.trim(), index.keys);
  if (!checked.ok) return { verdict: "invalid", why: checked.reason };
  const ticket = index.byId.get(checked.ticketId);
  if (!ticket) {
    return index.revoked.has(checked.ticketId)
      ? { verdict: "revoked", ticketId: checked.ticketId }
      : { verdict: "not_in_list", ticketId: checked.ticketId, sessionId: checked.sessionId };
  }
  const local = used.get(ticket.id);
  if (ticket.status === "used" || local) {
    const at = local?.at ?? ticket.first_at ?? "";
    return { verdict: "already_used", ticket, at, gate: local?.gate ?? ticket.first_gate };
  }
  if (ticket.session_id !== currentSessionId || checked.sessionId !== currentSessionId) {
    return { verdict: "wrong_session", ticket };
  }
  if (ticket.status === "pending") return { verdict: "waiting", ticket, why: "not_validated" };
  if (ticket.minor && !ticket.consent_ok) return { verdict: "waiting", ticket, why: "consent_missing" };
  return { verdict: "accepted", ticket };
}
