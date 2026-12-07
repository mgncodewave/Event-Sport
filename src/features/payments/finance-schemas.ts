import { z } from "zod";

export const settleSchema = z.object({
  eventId: z.uuid(),
  paymentId: z.uuid(),
  action: z.enum(["confirm", "fail"]),
  reason: z.string().trim().min(10).max(300),
  providerRef: z.string().trim().max(120).optional(),
});

export const REFUND_REASONS = [
  "late_no_seat",
  "double_payment",
  "registration_closed",
  "amount_mismatch",
  "event_cancelled",
  "medical",
  "error",
  "other",
] as const;

export const requestRefundSchema = z.object({
  eventId: z.uuid(),
  paymentId: z.uuid(),
  reason: z.enum(REFUND_REASONS),
  note: z.string().trim().max(500).optional(),
  amountFcfa: z.number().int().positive().max(10_000_000).optional(),
});

export const refundIdSchema = z.object({ eventId: z.uuid(), refundId: z.uuid() });
export const rejectRefundSchema = refundIdSchema.extend({ note: z.string().trim().min(5).max(500) });
export const markRefundedSchema = refundIdSchema.extend({ reference: z.string().trim().min(3).max(120) });

export const closeCashSchema = z.object({
  eventId: z.uuid(),
  sessionId: z.uuid(),
  countedFcfa: z.number().int().min(0).max(100_000_000),
  note: z.string().trim().max(500).optional(),
});

export const settingsSchema = z.object({
  eventId: z.uuid(),
  organizationId: z.uuid(),
  doubleValidation: z.number().int().positive().max(10_000_000),
  dailyCap: z.number().int().positive().max(100_000_000),
  gapAlert: z.number().int().positive().max(10_000_000),
});

export type FinanceResult = { ok: true; message: string } | { ok: false; message: string; reauth?: boolean };
