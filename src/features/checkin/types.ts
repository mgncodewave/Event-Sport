/** Shapes shared by the door application (browser) and its API routes. No secret, no server-only import. */

export interface ManifestSession {
  id: string;
  name: string;
  starts_at: string;
  ends_at: string;
}

export interface ManifestTicket {
  id: string;
  session_id: string;
  status: "pending" | "active" | "used";
  name: string;
  category: string;
  age: number | null;
  minor: boolean;
  consent_ok: boolean;
  docs_ok: boolean;
  phone_last4: string;
  ref: string;
  first_at: string | null;
  first_gate: string | null;
}

export interface SupervisorPinRecord {
  hash: string;
  salt: string;
  iterations: number;
}

/** What the server hands to a door device: the list to check against, with no network. Phones are masked to 4 digits. */
export interface Manifest {
  server_time: string;
  event_id: string;
  event_name: string;
  /** End of the agent's account (`null`: none). The phone refuses to decide after it, even with no network. */
  agent_until: string | null;
  device_id: string;
  sessions: ManifestSession[];
  tickets: ManifestTicket[];
  revoked: string[];
  supervisor: SupervisorPinRecord | null;
  /** Public keys to verify the signatures, `kid:base64url,…` (public by nature). */
  public_keys: string;
}

export type ScanKind = "scan" | "override";
export type ScanOutcome = "accepted" | "duplicate" | "refused" | "pending" | "override";

/** A scan as the device records it, then sends it. */
export interface QueuedScan {
  scanId: string;
  ticketId: string | null;
  sessionId: string | null;
  gate: string;
  scannedAt: string;
  kind: ScanKind;
  note: string | null;
}

export interface SyncResultRow {
  scan_id: string;
  outcome: ScanOutcome;
  reason: string | null;
  first_at?: string | null;
  first_gate?: string | null;
}

export interface SyncResponse {
  server_time: string;
  results: SyncResultRow[];
}
