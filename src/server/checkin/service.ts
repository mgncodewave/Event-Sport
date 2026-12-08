import "server-only";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import type { z } from "zod";
import type { Manifest, SyncResponse } from "@/features/checkin/types";
import { formatPublicKeys, toBase64Url } from "@/lib/crypto/ticket";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import type { Json } from "@/lib/supabase/database.types";
import type { AuthContext } from "@/server/auth/guards";
import { acceptedPublicKeys } from "@/server/tickets/keys";
import type { syncBody } from "./schemas";

type Supabase = AuthContext["supabase"];

/** PBKDF2 settings of the supervisor PIN. The same numbers are read back by the browser, which recomputes the hash offline. */
export const SUPERVISOR_PIN_ITERATIONS = 310_000;

interface PgError {
  code?: string;
  message?: string;
}

/**
 * The database speaks in short messages (`device_revoked`, `role_expired`…). The browser needs them to know whether to wipe
 * the local list, so they travel as `fields.reason`; nothing else leaks.
 */
export function mapCheckinError(error: PgError): AppError {
  const message = error.message ?? "";
  if (message.includes("device_revoked")) return new AppError("INTERDIT", { fields: { reason: "device_revoked" } });
  if (message.includes("role_expired")) return new AppError("INTERDIT", { fields: { reason: "role_expired" } });
  if (message.includes("device_unknown")) return new AppError("INTROUVABLE", { fields: { reason: "device_unknown" } });
  if (error.code === "42501") return new AppError("INTERDIT");
  if (error.code === "22023") return new AppError("VALIDATION");
  log.error("checkin_rpc_failed", { reason: error.code ?? "unknown" });
  return new AppError("ERREUR_INTERNE");
}

export async function enrolDevice(supabase: Supabase, eventId: string, label: string): Promise<{ deviceId: string }> {
  const { data, error } = await supabase.rpc("checkin_enroll_device", { p_event_id: eventId, p_label: label });
  if (error || !data) throw mapCheckinError(error ?? {});
  return { deviceId: data };
}

export async function loadManifest(supabase: Supabase, deviceId: string): Promise<Manifest> {
  const { data, error } = await supabase.rpc("checkin_manifest", { p_device_id: deviceId });
  if (error || !data) throw mapCheckinError(error ?? {});
  return { ...(data as unknown as Omit<Manifest, "public_keys">), public_keys: formatPublicKeys(acceptedPublicKeys()) };
}

export async function syncScans(supabase: Supabase, body: z.infer<typeof syncBody>): Promise<SyncResponse> {
  const scans = body.scans.map((s) => ({
    scan_id: s.scanId,
    ticket_id: s.ticketId,
    session_id: s.sessionId,
    gate: s.gate,
    scanned_at: s.scannedAt,
    kind: s.kind,
    note: s.note,
  })) satisfies Json;
  const { data, error } = await supabase.rpc("checkin_sync", {
    p_device_id: body.deviceId,
    p_scans: scans,
    p_clock_offset_ms: body.clockOffsetMs,
  });
  if (error || !data) throw mapCheckinError(error ?? {});
  return data as unknown as SyncResponse;
}

export async function revokeDevice(supabase: Supabase, deviceId: string): Promise<void> {
  const { error } = await supabase.rpc("revoke_checkin_device", { p_device_id: deviceId });
  if (error) throw mapCheckinError(error);
}

/** Stores the supervisor PIN of an event as a salted hash (the PIN itself is never kept). */
export async function setSupervisorPin(supabase: Supabase, eventId: string, pin: string): Promise<void> {
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(pin, salt, SUPERVISOR_PIN_ITERATIONS, 32, "sha256");
  const { error } = await supabase.rpc("set_checkin_supervisor_pin", {
    p_event_id: eventId,
    p_hash: toBase64Url(new Uint8Array(hash)),
    p_salt: toBase64Url(new Uint8Array(salt)),
    p_iterations: SUPERVISOR_PIN_ITERATIONS,
  });
  if (error) throw mapCheckinError(error);
}

export async function resolveIncident(supabase: Supabase, incidentId: string, resolution: string): Promise<void> {
  const { error } = await supabase.rpc("resolve_checkin_incident", {
    p_incident_id: incidentId,
    p_resolution: resolution,
  });
  if (error) throw mapCheckinError(error);
}
