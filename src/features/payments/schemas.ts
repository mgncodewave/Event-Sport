import { z } from "zod";

export const PAYMENT_OPERATORS = ["airtel", "moov"] as const;

/** The payer's number is typed as a person writes it; the server turns it into E.164 or refuses it. */
export const initiateSchema = z.object({
  registrationId: z.uuid(),
  operator: z.enum(PAYMENT_OPERATORS),
  msisdn: z.string().trim().min(8).max(20),
});
export type InitiateInput = z.infer<typeof initiateSchema>;

export const registrationOnlySchema = z.object({ registrationId: z.uuid() });

/** Sandbox panel (mock provider, never in production): which case to play for one payment. */
export const SANDBOX_SCENARIOS = ["success", "failed", "mismatch", "duplicate", "bad_signature"] as const;
export const sandboxSchema = z.object({
  paymentId: z.uuid(),
  scenario: z.enum(SANDBOX_SCENARIOS),
});
