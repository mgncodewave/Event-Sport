/**
 * FCFA amounts (RG-07): always integers, never decimals or floats.
 * Display: "5 000 FCFA" with a narrow no-break space (U+202F) as thousands separator
 * and a no-break space (U+00A0) before the currency.
 */
export const NARROW_NBSP = " ";
export const NBSP = " ";

export type Fcfa = number & { readonly __brand: "Fcfa" };

export function assertFcfa(value: number): Fcfa {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError("FCFA amounts must be safe integers");
  }
  return value as Fcfa;
}

export function formatFcfa(value: number): string {
  const amount = assertFcfa(value);
  const sign = amount < 0 ? "-" : "";
  const digits = Math.abs(amount).toString();
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, NARROW_NBSP);
  return `${sign}${grouped}${NBSP}FCFA`;
}

/**
 * Parses user input such as "5 000", "5000 FCFA" or "5.000" into an integer.
 * Returns null for anything that is not a whole, non-negative amount (decimals are refused, not rounded).
 */
export function parseFcfa(input: string): Fcfa | null {
  const cleaned = input
    .replace(/fcfa|xaf|f\s*cfa/gi, "")
    .replace(/[\s\u00a0\u202f]/g, "")
    .trim();
  // A dot is a thousands separator only in well-formed groups of three digits ("5.000", "1.250.000").
  // "5000.50" is a decimal amount: refused, never read as 500 050.
  const digits = /^\d{1,3}(\.\d{3})+$/.test(cleaned) ? cleaned.replaceAll(".", "") : cleaned;
  if (!/^\d{1,12}$/.test(digits)) return null;
  return assertFcfa(Number.parseInt(digits, 10));
}
