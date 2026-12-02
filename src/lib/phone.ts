/**
 * Phone numbers. Storage and APIs use E.164 ("+24162978604"). The S04 field shows "+241" fixed and
 * accepts the 8 national digits, with or without spaces (doc 01 M01-01).
 */
export const GABON_CALLING_CODE = "241";

export type E164 = `+${string}`;

const E164_PATTERN = /^\+[1-9]\d{6,14}$/;

export function isE164(value: string): value is E164 {
  return E164_PATTERN.test(value);
}

/**
 * Parses what a person types in the "+241" field. Accepts spaces, dots and dashes, a pasted
 * "+241" / "00241" prefix, and the former 9-digit form with a leading 0 ("062 97 86 04").
 * Returns null when it is not 8 digits.
 */
export function parseGabonNational(input: string): E164 | null {
  let digits = input.replace(/[\s.\-()]/g, "");
  if (digits.startsWith("+241")) digits = digits.slice(4);
  else if (digits.startsWith("00241")) digits = digits.slice(5);
  if (!/^\d+$/.test(digits)) return null;
  if (digits.length === 9 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length !== 8) return null;
  return `+${GABON_CALLING_CODE}${digits}`;
}

/** Allowed calling codes come from SMS_ALLOWED_COUNTRY_CODES (doc 09 §6.1: Gabon + explicit diaspora list). */
export function isAllowedCountry(phone: E164, allowedCodes: readonly string[]): boolean {
  return allowedCodes.some((code) => phone.startsWith(`+${code}`));
}

export function parseAllowedCodes(csv: string): string[] {
  return csv
    .split(",")
    .map((code) => code.trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
}

/** "+241 62 •• •• 04": enough for a person to recognise their number, never the full number on screen twice. */
export function maskPhone(phone: E164): string {
  const national = phone.startsWith(`+${GABON_CALLING_CODE}`) ? phone.slice(4) : phone.slice(1);
  const prefix = phone.startsWith(`+${GABON_CALLING_CODE}`) ? `+${GABON_CALLING_CODE} ` : "+";
  return `${prefix}${national.slice(0, 2)} •• •• ${national.slice(-2)}`;
}

/** "+241 62 97 86 04" for display of the person's own number. */
export function formatGabon(phone: E164): string {
  if (!phone.startsWith(`+${GABON_CALLING_CODE}`)) return phone;
  const n = phone.slice(4);
  return `+${GABON_CALLING_CODE} ${n.slice(0, 2)} ${n.slice(2, 4)} ${n.slice(4, 6)} ${n.slice(6, 8)}`;
}
