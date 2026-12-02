/**
 * Verification of Standard Webhooks signatures (https://www.standardwebhooks.com), used by
 * Supabase Auth hooks. Implemented with Web Crypto rather than a dependency: 40 lines, fully tested.
 *
 * Signed content: `${webhook-id}.${webhook-timestamp}.${body}`, HMAC-SHA256, base64.
 * Header `webhook-signature` holds one or more space-separated "v1,<base64>" entries.
 */
export class WebhookVerificationError extends Error {
  constructor(reason: string) {
    super(`webhook verification failed: ${reason}`);
    this.name = "WebhookVerificationError";
  }
}

const TOLERANCE_SECONDS = 5 * 60;

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Secret as configured in Supabase: "v1,whsec_<base64>". */
export function parseWebhookSecret(secret: string): Uint8Array<ArrayBuffer> {
  const match = /^v1,whsec_([A-Za-z0-9+/=]+)$/.exec(secret);
  if (!match?.[1]) throw new WebhookVerificationError("invalid secret format");
  return base64ToBytes(match[1]);
}

export async function signWebhook(secret: string, id: string, timestamp: number, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    parseWebhookSecret(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${timestamp}.${body}`));
  return `v1,${bytesToBase64(new Uint8Array(mac))}`;
}

export async function verifyWebhook(
  secret: string,
  headers: Headers,
  body: string,
  now: () => number = Date.now,
): Promise<void> {
  const id = headers.get("webhook-id");
  const timestampHeader = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || !timestampHeader || !signatures) throw new WebhookVerificationError("missing headers");

  const timestamp = Number(timestampHeader);
  if (!Number.isInteger(timestamp)) throw new WebhookVerificationError("invalid timestamp");
  // Replay protection: reject messages outside a 5-minute window.
  if (Math.abs(now() / 1000 - timestamp) > TOLERANCE_SECONDS)
    throw new WebhookVerificationError("timestamp out of range");

  const expected = await signWebhook(secret, id, timestamp, body);
  const valid = signatures.split(" ").some((candidate) => timingSafeEqual(candidate, expected));
  if (!valid) throw new WebhookVerificationError("bad signature");
}
