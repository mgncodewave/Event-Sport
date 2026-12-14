import { QUEUE_KEY } from "@/features/payments/manual-queue";
import { RECEIPTS_KEY } from "@/features/payments/receipt-store";
import type { TicketView } from "./types";

/**
 * What the phone keeps to show the ticket without network (D-098): the ticket view only, in IndexedDB of this site.
 * Never the private key (the browser never has it), never a document, never the API response cache (D-077).
 * Everything here is erased at sign-out and when the sign-in page opens.
 */
const DB_NAME = "events-sporting-billets";
const STORE = "tickets";
export const SHELL_CACHE = "billet-hors-ligne-v1";

export interface StoredTicket extends TicketView {
  storedAt: string;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: "registrationId" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export async function saveTicket(view: TicketView): Promise<void> {
  try {
    await run("readwrite", (s) => s.put({ ...view, storedAt: new Date().toISOString() } satisfies StoredTicket));
  } catch {
    // Storage can be blocked (private window): the ticket still shows online.
  }
}

export async function readTicket(registrationId: string): Promise<StoredTicket | null> {
  try {
    return ((await run("readonly", (s) => s.get(registrationId))) as StoredTicket | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function forgetTicket(registrationId: string): Promise<void> {
  try {
    await run("readwrite", (s) => s.delete(registrationId));
  } catch {
    // Nothing stored.
  }
}

/** Erases every ticket kept on this phone and the offline page shell (sign-out, sign-in page). Never throws. */
export async function purgeLocalTickets(): Promise<void> {
  try {
    await run("readwrite", (s) => s.clear());
  } catch {
    // Nothing stored.
  }
  try {
    // E2: the receipts and the offline declarations kept on this phone go with the tickets.
    localStorage.removeItem(RECEIPTS_KEY);
    localStorage.removeItem(QUEUE_KEY);
  } catch {
    // No storage.
  }
  try {
    await caches.delete(SHELL_CACHE);
  } catch {
    // No Cache API.
  }
}
