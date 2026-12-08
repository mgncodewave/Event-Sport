import { fromBase64Url, toBase64Url } from "@/lib/crypto/ticket";

/**
 * Door device storage protection (SEC-19, T25). The key comes from the agent's PIN (PBKDF2-SHA256, salted) and lives in memory
 * only: it is never written anywhere, so the list stored on the phone is unreadable without the PIN. AES-GCM authenticates:
 * a wrong PIN fails to open the check value, it does not produce garbage.
 */
export const PIN_ITERATIONS = 210_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export interface Sealed {
  iv: string;
  data: string;
}

function bytes(value: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(value);
}

export function randomSalt(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
}

export async function deriveKey(pin: string, salt: string, iterations: number): Promise<CryptoKey> {
  const saltBytes = fromBase64Url(salt);
  if (!saltBytes) throw new Error("bad_salt");
  const material = await crypto.subtle.importKey("raw", encoder.encode(pin), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: bytes(saltBytes), iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function seal(key: CryptoKey, value: unknown): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoder.encode(JSON.stringify(value)));
  return { iv: toBase64Url(iv), data: toBase64Url(new Uint8Array(data)) };
}

/** The value, or `null` when the key is wrong or the data was altered. */
export async function open<T>(key: CryptoKey, sealed: Sealed): Promise<T | null> {
  const iv = fromBase64Url(sealed.iv);
  const data = fromBase64Url(sealed.data);
  if (!iv || !data) return null;
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(iv) }, key, bytes(data));
    return JSON.parse(decoder.decode(plain)) as T;
  } catch {
    return null;
  }
}

/** Recomputes the supervisor PIN hash the server stored (PBKDF2-SHA256, 32 bytes) and compares it in constant time. */
export async function verifySupervisorPin(
  pin: string,
  record: { hash: string; salt: string; iterations: number },
): Promise<boolean> {
  const salt = fromBase64Url(record.salt);
  const expected = fromBase64Url(record.hash);
  if (!salt || !expected) return false;
  const material = await crypto.subtle.importKey("raw", encoder.encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: bytes(salt), iterations: record.iterations },
      material,
      256,
    ),
  );
  if (bits.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < bits.length; i++) diff |= (bits[i] ?? 0) ^ (expected[i] ?? 0);
  return diff === 0;
}
