import { deriveKey, open, PIN_ITERATIONS, randomSalt, seal, verifySupervisorPin } from "./crypto";
import { buildIndex, decide, type DoorIndex, type DoorVerdict } from "./decide";
import * as store from "./store";
import type { DeviceMeta, StoredScan } from "./store";
import type { Manifest, QueuedScan, ScanKind, SyncResponse } from "./types";

/** Wrong PINs allowed before the list is erased from the phone (T25). */
export const MAX_PIN_ATTEMPTS = 5;
/** Idle time before the phone locks itself and forgets the key. */
export const AUTO_LOCK_MS = 60_000;
/** More than this drift between the phone's clock and the server's raises an alert (SEC clock check). */
export const CLOCK_ALERT_MS = 120_000;
const VERIFIER_TEXT = "events-sporting-accueil";
const BATCH = 200;

/** The unlocked door: key in memory, list decrypted, passes recorded here and not yet confirmed. */
export interface DoorSession {
  key: CryptoKey;
  meta: DeviceMeta;
  manifest: Manifest;
  index: DoorIndex;
  used: Map<string, { at: string; gate: string }>;
  pending: number;
}

export type UnlockResult =
  | { status: "ok"; session: DoorSession }
  | { status: "wrong"; remaining: number }
  | { status: "wiped" }
  | { status: "expired" }
  | { status: "no_list" }
  | { status: "none" };

export async function enrol(input: {
  deviceId: string;
  eventId: string;
  eventName: string;
  label: string;
  gate: string;
  pin: string;
}): Promise<void> {
  const salt = randomSalt();
  const key = await deriveKey(input.pin, salt, PIN_ITERATIONS);
  await store.writeMeta({
    deviceId: input.deviceId,
    eventId: input.eventId,
    eventName: input.eventName,
    label: input.label,
    salt,
    iterations: PIN_ITERATIONS,
    verifier: await seal(key, VERIFIER_TEXT),
    failedAttempts: 0,
    clockOffsetMs: null,
    lastSyncAt: null,
    lastManifestAt: null,
    gate: input.gate,
  });
}

function usedFrom(scans: readonly StoredScan[]): Map<string, { at: string; gate: string }> {
  const used = new Map<string, { at: string; gate: string }>();
  for (const s of scans) {
    if (s.ticketId && s.local === "accepted" && !used.has(s.ticketId))
      used.set(s.ticketId, { at: s.scannedAt, gate: s.gate });
  }
  return used;
}

export async function unlock(pin: string): Promise<UnlockResult> {
  const meta = await store.readMeta();
  if (!meta) return { status: "none" };
  if (!meta.verifier) return { status: "wiped" };
  const key = await deriveKey(pin, meta.salt, meta.iterations);
  const proof = await open<string>(key, meta.verifier);
  if (proof !== VERIFIER_TEXT) {
    const failedAttempts = meta.failedAttempts + 1;
    if (failedAttempts >= MAX_PIN_ATTEMPTS) {
      await store.wipeSecrets();
      return { status: "wiped" };
    }
    await store.writeMeta({ ...meta, failedAttempts });
    return { status: "wrong", remaining: MAX_PIN_ATTEMPTS - failedAttempts };
  }
  const reset = { ...meta, failedAttempts: 0 };
  if (meta.failedAttempts !== 0) await store.writeMeta(reset);
  const sealed = await store.readSealedManifest();
  if (!sealed) return { status: "no_list" };
  const manifest = await open<Manifest>(key, sealed);
  if (!manifest) return { status: "no_list" };
  if (manifest.agent_until && correctedNow(reset) > Date.parse(manifest.agent_until)) {
    await store.wipeSecrets();
    return { status: "expired" };
  }
  const scans = await store.listScans();
  return {
    status: "ok",
    session: { key, meta: reset, manifest, index: buildIndex(manifest), used: usedFrom(scans), pending: scans.length },
  };
}

/** The PIN proves itself by opening the check value; used right after enrolment, before the first list arrives. */
export async function unlockWithoutList(pin: string): Promise<CryptoKey | null> {
  const meta = await store.readMeta();
  if (!meta?.verifier) return null;
  const key = await deriveKey(pin, meta.salt, meta.iterations);
  return (await open<string>(key, meta.verifier)) === VERIFIER_TEXT ? key : null;
}

/** Offset of the phone clock against the server's, from the middle of the request (ms; positive = phone is behind). */
export function measureOffset(serverTime: string, sentAt: number, receivedAt: number): number {
  return Math.round(new Date(serverTime).getTime() - (sentAt + receivedAt) / 2);
}

export function correctedNow(meta: Pick<DeviceMeta, "clockOffsetMs">, now = Date.now()): number {
  return now + (meta.clockOffsetMs ?? 0);
}

export async function installManifest(
  key: CryptoKey,
  manifest: Manifest,
  offsetMs: number | null,
): Promise<DoorSession> {
  const meta = await store.readMeta();
  if (!meta) throw new Error("no_device");
  await store.writeSealedManifest(await seal(key, manifest));
  const next: DeviceMeta = {
    ...meta,
    lastManifestAt: new Date().toISOString(),
    clockOffsetMs: offsetMs ?? meta.clockOffsetMs,
  };
  await store.writeMeta(next);
  const scans = await store.listScans();
  return { key, meta: next, manifest, index: buildIndex(manifest), used: usedFrom(scans), pending: scans.length };
}

export interface ScanOutcome {
  verdict: DoorVerdict;
  scanId: string;
  /** Decision time of this scan in ms (signature + lookup), to keep under the 1 s promise. */
  ms: number;
}

/** Decides a token and records the pass. Everything here is local: it works with the network cut. */
export async function scanToken(
  session: DoorSession,
  token: string,
  sessionId: string,
  gate: string,
): Promise<ScanOutcome> {
  const started = performance.now();
  const verdict = decide(token, session.index, session.used, sessionId);
  const ms = Math.round(performance.now() - started);
  const scanId = crypto.randomUUID();
  const at = new Date(correctedNow(session.meta)).toISOString();
  const ticketId = "ticket" in verdict ? verdict.ticket.id : "ticketId" in verdict ? verdict.ticketId : null;
  // Refused tokens that are not authentic (bad signature, garbage) are not recorded: nothing to attach them to.
  if (verdict.verdict !== "invalid") {
    const scan: StoredScan = {
      scanId,
      ticketId,
      sessionId: ticketId ? sessionId : null,
      gate,
      scannedAt: at,
      kind: "scan",
      note: null,
      local: verdict.verdict === "accepted" ? "accepted" : verdict.verdict,
    };
    await store.addScan(scan);
    session.pending += 1;
    if (verdict.verdict === "accepted") session.used.set(verdict.ticket.id, { at, gate });
  }
  return { verdict, scanId, ms };
}

/**
 * Entry by waiver (S22, offline): reserved to a supervisor, who types their PIN. The reason is mandatory and the entry is
 * flagged for review at sync (an `override` incident).
 */
export async function recordWaiver(
  session: DoorSession,
  input: { ticketId: string; sessionId: string; gate: string; reason: string; supervisorPin: string },
): Promise<{ ok: true } | { ok: false; why: "no_supervisor" | "bad_pin" | "reason_required" }> {
  const record = session.manifest.supervisor;
  if (!record) return { ok: false, why: "no_supervisor" };
  const reason = input.reason.trim();
  if (reason.length < 5) return { ok: false, why: "reason_required" };
  if (!(await verifySupervisorPin(input.supervisorPin, record))) return { ok: false, why: "bad_pin" };
  const at = new Date(correctedNow(session.meta)).toISOString();
  await store.addScan({
    scanId: crypto.randomUUID(),
    ticketId: input.ticketId,
    sessionId: input.sessionId,
    gate: input.gate,
    scannedAt: at,
    kind: "override" satisfies ScanKind,
    note: reason,
    local: "override",
  });
  session.pending += 1;
  session.used.set(input.ticketId, { at, gate: input.gate });
  return { ok: true };
}

export type SyncState =
  | { status: "done"; sent: number; conflicts: number; offsetMs: number | null }
  | { status: "offline"; remaining: number }
  | { status: "revoked"; reason: "device_revoked" | "role_expired" | "device_unknown" }
  | { status: "failed"; remaining: number };

export type PostSync = (body: {
  deviceId: string;
  clockOffsetMs: number | null;
  scans: QueuedScan[];
}) => Promise<{ ok: true; data: SyncResponse } | { ok: false; offline?: boolean; reason?: string }>;

/** Sends the queue in batches, oldest first. A batch is removed from the phone only once the server confirmed it. */
export async function syncQueue(session: DoorSession, post: PostSync): Promise<SyncState> {
  let sent = 0;
  let conflicts = 0;
  let offsetMs: number | null = null;
  for (;;) {
    const scans = (await store.listScans()).slice(0, BATCH);
    if (scans.length === 0 && sent > 0) break;
    const t0 = Date.now();
    const answer = await post({
      deviceId: session.meta.deviceId,
      clockOffsetMs: session.meta.clockOffsetMs,
      scans: scans.map(({ local: _local, ...scan }) => scan),
    });
    if (!answer.ok) {
      if (answer.offline) return { status: "offline", remaining: (await store.listScans()).length };
      if (
        answer.reason === "device_revoked" ||
        answer.reason === "role_expired" ||
        answer.reason === "device_unknown"
      ) {
        return { status: "revoked", reason: answer.reason };
      }
      return { status: "failed", remaining: (await store.listScans()).length };
    }
    offsetMs = measureOffset(answer.data.server_time, t0, Date.now());
    const byId = new Map(scans.map((s) => [s.scanId, s]));
    for (const row of answer.data.results) {
      const local = byId.get(row.scan_id)?.local;
      if (local === "accepted" && row.outcome !== "accepted") conflicts += 1;
    }
    await store.removeScans(answer.data.results.map((r) => r.scan_id));
    sent += scans.length;
    if (scans.length < BATCH) break;
  }
  const meta = await store.readMeta();
  if (meta) {
    const next = { ...meta, lastSyncAt: new Date().toISOString(), clockOffsetMs: offsetMs ?? meta.clockOffsetMs };
    await store.writeMeta(next);
    session.meta = next;
  }
  session.pending = (await store.listScans()).length;
  return { status: "done", sent, conflicts, offsetMs };
}

export async function pendingCount(): Promise<number> {
  return (await store.listScans()).length;
}

/** Clears what the phone holds at the end of the session. The queue is kept unless it is empty. */
export async function endSession(): Promise<{ keptScans: number }> {
  const remaining = await store.listScans();
  if (remaining.length === 0) await store.wipeAll();
  else await store.wipeSecrets();
  return { keptScans: remaining.length };
}
