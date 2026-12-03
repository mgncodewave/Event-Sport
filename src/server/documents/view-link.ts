import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { VIEW_LINK_SECONDS } from "@/features/documents/constants";

/*
 * A link to open one document, signed, bound to one document AND one person, valid 5 minutes (doc 09 §7.3).
 * The link is not what grants access (the session and the role are checked again when it is opened): it only makes
 * the address impossible to guess or to reuse for another document, and short-lived if it leaks into a history.
 */

interface Payload {
  d: string; // document id
  u: string; // reviewer id
  e: number; // expiry, seconds since the epoch
}

const b64 = (input: Buffer | string) => Buffer.from(input).toString("base64url");

/** The signing key: its own secret in production, derived from the activity secret (never the same bytes) elsewhere. */
export function linkKey(env: { DOCUMENT_LINK_SECRET?: string; SESSION_ACTIVITY_SECRET: string }): Buffer {
  if (env.DOCUMENT_LINK_SECRET) return Buffer.from(env.DOCUMENT_LINK_SECRET);
  return Buffer.from(hkdfSync("sha256", env.SESSION_ACTIVITY_SECRET, "event-sport", "document-view-link", 32));
}

export function signViewLink(key: Buffer, documentId: string, userId: string, nowSeconds: number): string {
  const payload = b64(
    JSON.stringify({ d: documentId, u: userId, e: nowSeconds + VIEW_LINK_SECONDS } satisfies Payload),
  );
  return `${payload}.${b64(createHmac("sha256", key).update(payload).digest())}`;
}

export type LinkCheck = { ok: true } | { ok: false; reason: "malformed" | "signature" | "expired" | "mismatch" };

export function verifyViewLink(
  key: Buffer,
  link: string,
  documentId: string,
  userId: string,
  nowSeconds: number,
): LinkCheck {
  const [payload, signature, extra] = link.split(".");
  if (!payload || !signature || extra !== undefined) return { ok: false, reason: "malformed" };
  const expected = createHmac("sha256", key).update(payload).digest();
  let given: Buffer;
  try {
    given = Buffer.from(signature, "base64url");
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, reason: "signature" };
  let data: Payload;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Payload;
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (typeof data.e !== "number" || data.e < nowSeconds) return { ok: false, reason: "expired" };
  if (data.d !== documentId || data.u !== userId) return { ok: false, reason: "mismatch" };
  return { ok: true };
}
