import type { Sealed } from "./crypto";
import type { QueuedScan } from "./types";

/**
 * What a door phone keeps (D-103). Two kinds of data, kept apart:
 *  - sealed: the list of the event (names, categories, ages) is only ever written encrypted with the key of the PIN;
 *  - clear: the device's own settings and the queue of scans. A scan holds identifiers and a time (no name, no phone),
 *    so a wipe of the list after wrong PINs never loses a pass that has not reached the server yet.
 */
const DB_NAME = "events-sporting-accueil";
const META = "meta";
const SCANS = "scans";

export interface DeviceMeta {
  deviceId: string;
  eventId: string;
  eventName: string;
  label: string;
  salt: string;
  iterations: number;
  /** A known text sealed with the PIN key: opening it proves the PIN. `null` once wiped. */
  verifier: Sealed | null;
  failedAttempts: number;
  clockOffsetMs: number | null;
  lastSyncAt: string | null;
  lastManifestAt: string | null;
  gate: string;
}

export interface StoredScan extends QueuedScan {
  /** Outcome known locally at the time of the scan. */
  local: string;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(META);
      request.result.createObjectStore(SCANS, { keyPath: "scanId" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(
  store: string,
  mode: IDBTransactionMode,
  action: (s: IDBObjectStore) => IDBRequest<T> | undefined,
): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction(store, mode);
      const request = action(transaction.objectStore(store));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function readMeta(): Promise<DeviceMeta | null> {
  return ((await run<DeviceMeta>(META, "readonly", (s) => s.get("device"))) as DeviceMeta | undefined) ?? null;
}

export async function writeMeta(meta: DeviceMeta): Promise<void> {
  await run(META, "readwrite", (s) => s.put(meta, "device"));
}

export async function readSealedManifest(): Promise<Sealed | null> {
  return ((await run<Sealed>(META, "readonly", (s) => s.get("manifest"))) as Sealed | undefined) ?? null;
}

export async function writeSealedManifest(sealed: Sealed): Promise<void> {
  await run(META, "readwrite", (s) => s.put(sealed, "manifest"));
}

export async function addScan(scan: StoredScan): Promise<void> {
  await run(SCANS, "readwrite", (s) => s.put(scan));
}

/** Pending scans, oldest first (the order the server replays them in). */
export async function listScans(): Promise<StoredScan[]> {
  const all = ((await run<StoredScan[]>(SCANS, "readonly", (s) => s.getAll())) as StoredScan[] | undefined) ?? [];
  return all.sort((a, b) => a.scannedAt.localeCompare(b.scannedAt) || a.scanId.localeCompare(b.scanId));
}

export async function removeScans(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(SCANS, "readwrite");
      const store = transaction.objectStore(SCANS);
      for (const id of ids) store.delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

/** Erases the list and the PIN check, keeps the queue of scans (identifiers only) so that no pass is lost. */
export async function wipeSecrets(): Promise<void> {
  const meta = await readMeta();
  await run(META, "readwrite", (s) => s.delete("manifest"));
  if (meta) await writeMeta({ ...meta, verifier: null, lastManifestAt: null });
}

/** Erases everything, queue included. Only after the queue is confirmed empty (or on purpose by a supervisor). */
export function wipeAll(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => resolve();
    request.onblocked = () => resolve();
  });
}
