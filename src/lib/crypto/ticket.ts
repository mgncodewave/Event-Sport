import { ed25519 } from "@noble/curves/ed25519.js";

/**
 * Signed tickets (P08, doc 09 §9, doc 02 §8.1). Isomorphic: the server signs, the server AND the browser verify
 * (the door application checks a QR with no network, P09). This file holds no secret and imports nothing server-only.
 *
 * A token is `v1.<ticketId>.<sessionId>.<kid>.<signature>`, every part base64url:
 *   - ticketId, sessionId: the 16 bytes of the two UUIDs (opaque identifiers, no personal data);
 *   - kid: the identifier of the key that signed, so that two public keys are accepted during a rotation;
 *   - signature: Ed25519 over the ASCII text `v1.<ticketId>.<sessionId>.<kid>` (the first four parts as written).
 * Ed25519 signatures are deterministic: signing the same ticket with the same key always gives the same token.
 */

export const TICKET_VERSION = "v1";
const KID_PATTERN = /^[A-Za-z0-9_-]{1,16}$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const encoder = new TextEncoder();

/** Public keys accepted to verify, by `kid` (32 raw bytes each). */
export type TicketPublicKeys = ReadonlyMap<string, Uint8Array>;

export type TicketRefusal = "malformed" | "unsupported_version" | "unknown_kid" | "bad_signature";

export type TicketVerification =
  { ok: true; ticketId: string; sessionId: string; kid: string } | { ok: false; reason: TicketRefusal };

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function fromBase64Url(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  const padded = text.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (text.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function uuidToBytes(uuid: string): Uint8Array {
  if (!UUID_PATTERN.test(uuid)) throw new Error("ticket: not a UUID");
  const hex = uuid.replaceAll("-", "");
  const bytes = new Uint8Array(16);
  for (let i = 0; i < 16; i++) bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

function bytesToUuid(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function isValidKid(kid: string): boolean {
  return KID_PATTERN.test(kid);
}

/** The public key (32 bytes) that goes with a private seed (32 bytes). */
export function publicKeyOf(privateKey: Uint8Array): Uint8Array {
  return ed25519.getPublicKey(privateKey);
}

/** Signs the ticket. `privateKey` is the 32-byte seed. Server only: the caller reads it from a secret, never from the browser. */
export function signTicketToken(input: {
  ticketId: string;
  sessionId: string;
  kid: string;
  privateKey: Uint8Array;
}): string {
  if (!KID_PATTERN.test(input.kid)) throw new Error("ticket: invalid kid");
  if (input.privateKey.length !== 32) throw new Error("ticket: the private key must be 32 bytes");
  const head = [
    TICKET_VERSION,
    toBase64Url(uuidToBytes(input.ticketId)),
    toBase64Url(uuidToBytes(input.sessionId)),
    input.kid,
  ].join(".");
  const signature = ed25519.sign(encoder.encode(head), input.privateKey);
  return `${head}.${toBase64Url(signature)}`;
}

/** Checks the shape, the key and the signature. Never throws: a hostile string is a refusal. */
export function verifyTicketToken(token: string, keys: TicketPublicKeys): TicketVerification {
  if (typeof token !== "string" || token.length > 300) return { ok: false, reason: "malformed" };
  const parts = token.split(".");
  if (parts.length !== 5) return { ok: false, reason: "malformed" };
  const [version, ticketPart, sessionPart, kid, signaturePart] = parts as [string, string, string, string, string];
  if (version !== TICKET_VERSION)
    return { ok: false, reason: /^v\d+$/.test(version) ? "unsupported_version" : "malformed" };
  const ticketBytes = fromBase64Url(ticketPart);
  const sessionBytes = fromBase64Url(sessionPart);
  const signature = fromBase64Url(signaturePart);
  if (!ticketBytes || ticketBytes.length !== 16 || !sessionBytes || sessionBytes.length !== 16) {
    return { ok: false, reason: "malformed" };
  }
  if (!signature || signature.length !== 64 || !KID_PATTERN.test(kid)) return { ok: false, reason: "malformed" };
  const publicKey = keys.get(kid);
  if (!publicKey) return { ok: false, reason: "unknown_kid" };
  let valid = false;
  try {
    valid = ed25519.verify(signature, encoder.encode(`${version}.${ticketPart}.${sessionPart}.${kid}`), publicKey);
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "bad_signature" };
  return { ok: true, ticketId: bytesToUuid(ticketBytes), sessionId: bytesToUuid(sessionBytes), kid };
}

/**
 * Reads a list of public keys written `kid:base64url,kid:base64url`. Invalid entries are an error (a silently dropped key
 * would turn good tickets into refusals at the door).
 */
export function parsePublicKeys(list: string): Map<string, Uint8Array> {
  const keys = new Map<string, Uint8Array>();
  for (const entry of list
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean)) {
    const [kid, encoded, ...rest] = entry.split(":");
    const bytes = encoded === undefined ? null : fromBase64Url(encoded);
    if (rest.length > 0 || !kid || !KID_PATTERN.test(kid) || !bytes || bytes.length !== 32) {
      throw new Error(`ticket: invalid public key entry "${kid ?? ""}" (expected kid:base64url of 32 bytes)`);
    }
    keys.set(kid, bytes);
  }
  return keys;
}

export function formatPublicKeys(keys: ReadonlyMap<string, Uint8Array>): string {
  return Array.from(keys, ([kid, bytes]) => `${kid}:${toBase64Url(bytes)}`).join(",");
}

/** SHA-256 of a token as lowercase hex (the database keeps this, never the token). Works in Node and in browsers. */
export async function hashTicketToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
