/** What the desk search returns for one file: just enough to hand over the right receipt. */
export interface DeskResult {
  registrationId: string;
  deskCode: string;
  participantLabel: string;
  categoryLabel: string;
  amountFcfa: number;
  status: "reserved_cash" | "pending_payment" | "expired";
  reservedUntil: string | null;
}

export type DeskActionResult<T> = { ok: true; data: T } | { ok: false; message: string };
