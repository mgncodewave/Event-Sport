/**
 * Helpers on verified JWT claims (from `supabase.auth.getClaims()`, which checks the signature).
 */
export interface VerifiedClaims {
  sub: string;
  aal?: string;
  amr?: ({ method: string; timestamp: number } | string)[];
  session_id?: string;
  phone?: string;
}

/** Last full authentication time (epoch seconds), from the `amr` entries; null if unknown (fail closed). */
export function authenticatedAt(claims: VerifiedClaims): number | null {
  const stamps = (claims.amr ?? []).flatMap((entry) => (typeof entry === "object" ? [entry.timestamp] : []));
  return stamps.length ? Math.max(...stamps) : null;
}

export function isAal2(claims: VerifiedClaims): boolean {
  return claims.aal === "aal2";
}
