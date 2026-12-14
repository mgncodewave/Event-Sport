import type { ReceiptPrint } from "./verifiable-receipt";

/**
 * Receipts already opened on this phone, to show them again without network (E2). The receipt only, never a payment
 * detail beyond what is printed; erased at sign-out with the tickets (purgeLocalTickets).
 */
export const RECEIPTS_KEY = "events-sporting-recus";
const MAX_KEPT = 20;

function read(): Record<string, ReceiptPrint & { storedAt: string }> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECEIPTS_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Record<string, ReceiptPrint & { storedAt: string }>) : {};
  } catch {
    return {};
  }
}

export function keepReceipt(receipt: ReceiptPrint): void {
  try {
    const all = { ...read(), [receipt.id]: { ...receipt, storedAt: new Date().toISOString() } };
    const newest = Object.values(all)
      .sort((a, b) => b.storedAt.localeCompare(a.storedAt))
      .slice(0, MAX_KEPT);
    localStorage.setItem(RECEIPTS_KEY, JSON.stringify(Object.fromEntries(newest.map((r) => [r.id, r]))));
  } catch {
    // Storage blocked: the receipt still shows online.
  }
}

export function keptReceipt(id: string): ReceiptPrint | null {
  return read()[id] ?? null;
}
