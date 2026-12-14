import { z } from "zod";

/**
 * Manual Airtel Money / Moov Money payment (E2, D-124): the participant sends the money from their own phone to the
 * organizer's number, then declares the transfer; the organizer checks it in the operator's own application. Shared by
 * the browser (forms, offline queue) and the server (routes): nothing here decides, the database does.
 */
export const OPERATORS = ["airtel", "moov"] as const;
export type Operator = (typeof OPERATORS)[number];

export const PROOF_MAX_BYTES = 1_048_576;
export const PROOF_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const PROOF_BUCKET = "payment-proofs";

/** What an operator's SMS calls the transfer: letters, digits, dots and dashes; spaces are dropped, case does not count. */
export function normaliseTransactionId(value: string): string {
  return value.replace(/\s+/g, "").toUpperCase();
}
const TRANSACTION = /^[A-Z0-9][A-Z0-9.-]{3,39}$/;

/** "2026-12-16T14:05" typed on a phone in Libreville, as an instant. Libreville is UTC+1 all year (no summer time). */
export function paidAtFromLocal(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+01:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** The same instant, back in the field's format (default value: now, in Libreville). */
export function localFromDate(date: Date): string {
  return new Date(date.getTime() + 3_600_000).toISOString().slice(0, 16);
}

export const startManualSchema = z.object({ registrationId: z.uuid() });

export const declareSchema = z.object({
  paymentId: z.uuid(),
  operator: z.enum(OPERATORS),
  senderPhone: z.string().trim().min(8).max(20),
  transactionId: z
    .string()
    .max(60)
    .transform(normaliseTransactionId)
    .refine((value) => TRANSACTION.test(value), "invalid_transaction"),
  paidAt: z.string().refine((value) => paidAtFromLocal(value) !== null, "invalid_date"),
});
export type DeclareInput = z.input<typeof declareSchema>;

export const verifySchema = z
  .object({
    eventId: z.uuid(),
    paymentId: z.uuid(),
    decision: z.enum(["confirm", "reject", "needs_info"]),
    received: z.coerce.number().int().min(0).max(10_000_000).optional(),
    note: z.string().trim().max(500).optional().default(""),
    acceptDifference: z.boolean().optional().default(false),
  })
  .refine((value) => value.decision !== "confirm" || (value.received ?? 0) > 0, { path: ["received"] })
  .refine((value) => value.decision === "confirm" || value.note.length >= 5, { path: ["note"] });

export const methodSchema = z.object({
  eventId: z.uuid(),
  operator: z.enum(OPERATORS),
  phone: z.string().trim().min(8).max(20),
  beneficiary: z.string().trim().min(2).max(80),
  instructions: z.string().trim().max(600).optional().default(""),
  active: z.boolean(),
});

/** What a participant sees of their manual payment. "expired" is computed from the file's hold, never stored. */
export type ManualStage = "awaiting" | "declared" | "needs_info" | "rejected" | "expired" | "confirmed";

export interface ManualPaymentView {
  id: string;
  status: "awaiting_payment" | "declared" | "needs_info" | "rejected" | "confirmed";
  amountFcfa: number;
  reference: string;
  deadline: string | null;
  operator: Operator | null;
  transactionId: string | null;
  decisionNote: string | null;
  declarationCount: number;
}

export interface PaymentMethodView {
  operator: Operator;
  phone: string;
  beneficiary: string;
  instructions: string | null;
}

export function manualStage(view: ManualPaymentView, now: Date): ManualStage {
  if (view.status === "confirmed") return "confirmed";
  if (view.status === "declared") return "declared";
  if (view.deadline && new Date(view.deadline).getTime() <= now.getTime()) return "expired";
  if (view.status === "needs_info") return "needs_info";
  if (view.status === "rejected") return "rejected";
  return "awaiting";
}

/** At most 5 declarations per payment (anti-fraud); the database refuses the sixth anyway. */
export const MAX_DECLARATIONS = 5;
