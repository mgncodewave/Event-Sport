import "server-only";
import { createHash } from "node:crypto";
import { serverEnv } from "@/lib/env";
import {
  fromBase64Url,
  parsePublicKeys,
  publicKeyOf,
  signTicketToken,
  verifyTicketToken,
  type TicketPublicKeys,
  type TicketVerification,
} from "@/lib/crypto/ticket";

/**
 * The signing key of the tickets and the public keys accepted (doc 09 §9.3). The private key lives only in this process,
 * read from `TICKET_SIGNING_KEY`. Off production, when it is not set, a key is derived from another server secret so that
 * a development server works without any step (its tickets are worth nothing: nobody else knows that derivation input).
 */
interface Keyring {
  kid: string;
  privateKey: Uint8Array;
  publicKeys: Map<string, Uint8Array>;
}

let cached: Keyring | undefined;

function loadKeyring(): Keyring {
  const env = serverEnv();
  let privateKey: Uint8Array;
  if (env.TICKET_SIGNING_KEY) {
    const bytes = fromBase64Url(env.TICKET_SIGNING_KEY);
    if (!bytes || bytes.length !== 32) throw new Error("TICKET_SIGNING_KEY must be 32 bytes in base64url");
    privateKey = bytes;
  } else {
    privateKey = new Uint8Array(createHash("sha256").update(`ticket-dev-key:${env.SESSION_ACTIVITY_SECRET}`).digest());
  }
  const publicKeys = env.TICKET_PUBLIC_KEYS ? parsePublicKeys(env.TICKET_PUBLIC_KEYS) : new Map<string, Uint8Array>();
  publicKeys.set(env.TICKET_KEY_ID, publicKeyOf(privateKey));
  return { kid: env.TICKET_KEY_ID, privateKey, publicKeys };
}

function keyring(): Keyring {
  cached ??= loadKeyring();
  return cached;
}

/** Signs a ticket with the current key. */
export function signTicket(ticketId: string, sessionId: string): string {
  const { kid, privateKey } = keyring();
  return signTicketToken({ ticketId, sessionId, kid, privateKey });
}

/** The public keys the application accepts (and hands to the door application). Public by nature. */
export function acceptedPublicKeys(): TicketPublicKeys {
  return keyring().publicKeys;
}

export function verifyTicket(token: string): TicketVerification {
  return verifyTicketToken(token, keyring().publicKeys);
}

/** Tests only: forget the cached keys after changing the environment. */
export function resetTicketKeys(): void {
  cached = undefined;
}
