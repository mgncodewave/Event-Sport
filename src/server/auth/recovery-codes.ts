import "server-only";

/**
 * Staff MFA recovery codes (doc 09 §6.2): 10 codes of 10 characters, shown once, stored hashed.
 * Alphabet without ambiguous characters (0/O, 1/I/L) so they can be copied by hand from paper.
 */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const RECOVERY_CODE_COUNT = 10;

export function generateRecoveryCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  // 256 % 31 introduces a tiny bias (< 1 %), acceptable for 50-bit single-use codes behind rate limits.
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]);
  return `${chars.slice(0, 5).join("")}-${chars.slice(5).join("")}`;
}

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({ length: count }, generateRecoveryCode);
}

/** Normalises what a person types ("abcde fghij", "ABCDE-FGHIJ") before hashing. */
export function normalizeRecoveryCode(input: string): string {
  const compact = input.toUpperCase().replace(/[^0-9A-Z]/g, "");
  return compact.length === 10 ? `${compact.slice(0, 5)}-${compact.slice(5)}` : compact;
}

export async function hashRecoveryCode(code: string, pepper: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`recovery:${pepper}:${normalizeRecoveryCode(code)}`),
  );
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
