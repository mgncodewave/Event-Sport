import { createHmac, timingSafeEqual } from "node:crypto";
import { WebhookRejection } from "./provider";

/**
 * Signature of a notification: HMAC-SHA256 over `timestamp + "." + rawBody`, hex, compared in constant time, with a
 * 5-minute tolerance against replays (doc 09 annexe B). The scheme is illustrative: a real aggregator has its own
 * (a different HMAC, or an asymmetric signature), and its adapter replaces this file's use, not the callers.
 */
export const SIGNATURE_TOLERANCE_SECONDS = 300;

export function signPayload(secret: string, timestamp: number | string, rawBody: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
}

/** Throws `WebhookRejection` (with the reason the journal keeps) unless the signature and the timestamp are right. */
export function assertSignature(input: {
  secret: string;
  rawBody: string;
  signature: string | null;
  timestamp: string | null;
  now?: () => number;
  toleranceSeconds?: number;
}): void {
  if (!input.signature) throw new WebhookRejection("signature_missing");
  if (!input.timestamp || !/^\d{1,12}$/.test(input.timestamp)) throw new WebhookRejection("timestamp_invalid");
  const seconds = Number(input.timestamp);
  const now = (input.now ?? Date.now)() / 1000;
  if (Math.abs(now - seconds) > (input.toleranceSeconds ?? SIGNATURE_TOLERANCE_SECONDS)) {
    throw new WebhookRejection("timestamp_stale");
  }
  const expected = createHmac("sha256", input.secret).update(`${input.timestamp}.${input.rawBody}`).digest();
  // Hex decoding never throws: a bad character just gives a shorter buffer, refused by the length check.
  const given = Buffer.from(input.signature, "hex");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new WebhookRejection("signature_invalid");
  }
}
