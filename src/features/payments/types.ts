export type PaymentState = "pending" | "confirmed" | "failed" | "expired" | "mismatch";

/** What the screens know of a payment: never the payer's full number, never anything the aggregator said. */
export interface PaymentView {
  id: string;
  status: PaymentState;
  amountFcfa: number;
  expiresAt: string | null;
  payerMasked: string | null;
  receiptNumber: number | null;
}

export interface InitiateResponse {
  ok: boolean;
  code?: string;
  paymentId?: string;
  amountFcfa?: number;
  expiresAt?: string;
  payerMasked?: string;
  reused?: boolean;
}
