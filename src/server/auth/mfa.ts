import "server-only";
import { serverEnv } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { DatabaseRateLimiter, hashKey, type RateRule } from "@/lib/rate-limit";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { generateRecoveryCodes, hashRecoveryCode } from "./recovery-codes";

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

export async function limit(rule: RateRule, rawKey: string) {
  const env = serverEnv();
  const decision = await new DatabaseRateLimiter(createSupabaseAdminClient()).consume(
    rule,
    await hashKey(rawKey, env.RATE_LIMIT_PEPPER),
  );
  if (!decision.allowed) {
    throw new AppError("TROP_DE_REQUETES", { fields: { retryAfterSeconds: String(decision.retryAfterSeconds) } });
  }
}

/** The signed-in user (any aal), from verified claims. */
export async function currentUser(supabase: ServerClient) {
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) throw new AppError("NON_AUTHENTIFIE");
  return { userId: sub, aal: data.claims.aal };
}

export async function totpFactors(supabase: ServerClient) {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw new AppError("ERREUR_INTERNE", { cause: error });
  const totp = data.all.filter((f) => f.factor_type === "totp");
  return {
    verified: totp.filter((f) => f.status === "verified"),
    unverified: totp.filter((f) => f.status !== "verified"),
  };
}

/** Creates 10 new recovery codes, replaces the old ones, returns them in clear ONCE. */
export async function issueRecoveryCodes(userId: string): Promise<string[]> {
  const codes = generateRecoveryCodes();
  const pepper = serverEnv().RATE_LIMIT_PEPPER;
  const hashes = await Promise.all(codes.map((code) => hashRecoveryCode(code, pepper)));
  const { error } = await createSupabaseAdminClient().rpc("mfa_recovery_codes_replace", {
    p_profile_id: userId,
    p_hashes: hashes,
  });
  if (error) throw new AppError("ERREUR_INTERNE", { cause: error });
  return codes;
}

/**
 * Lost phone: a valid recovery code removes the TOTP factors so the person can enrol a new one.
 * Raises an alert (doc 09 §6.2: "leur utilisation déclenche une alerte").
 */
export async function consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  const hash = await hashRecoveryCode(code, serverEnv().RATE_LIMIT_PEPPER);
  const { data: ok, error } = await admin.rpc("mfa_recovery_code_consume", { p_profile_id: userId, p_hash: hash });
  if (error) throw new AppError("ERREUR_INTERNE", { cause: error });
  if (!ok) return false;
  const { data: factors } = await admin.auth.admin.mfa.listFactors({ userId });
  for (const factor of factors?.factors ?? []) {
    await admin.auth.admin.mfa.deleteFactor({ userId, id: factor.id });
  }
  log.warn("mfa_recovery_code_used", { user: userId });
  return true;
}
