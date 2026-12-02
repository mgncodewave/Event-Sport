/**
 * Signed "last activity" cookie for staff inactivity timeouts (doc 09 §6.3).
 * Value: "<epochSeconds>.<base64url HMAC-SHA256>". HttpOnly, so scripts cannot forge or read it.
 */
export const ACTIVITY_COOKIE = "es_activity";

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
  let binary = "";
  for (const byte of mac) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function signActivity(secret: string, epochSeconds: number): Promise<string> {
  return `${epochSeconds}.${await hmac(secret, `activity:${epochSeconds}`)}`;
}

/** Returns the timestamp if the signature is valid, otherwise null (treated as "unknown"). */
export async function readActivity(secret: string, value: string | undefined): Promise<number | null> {
  if (!value) return null;
  const [stamp, signature] = value.split(".");
  if (!stamp || !signature || !/^\d{1,12}$/.test(stamp)) return null;
  const expected = await hmac(secret, `activity:${stamp}`);
  if (expected.length !== signature.length) return null;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0 ? Number(stamp) : null;
}
