import type { Database } from "@/lib/supabase/database.types";

/**
 * Session rules per role (doc 09 §6.3). Supabase issues one global session lifetime; these stricter
 * limits are enforced by the server on top of it (proxy + guards), and the session is signed out when exceeded.
 */
export type AppRole = Database["public"]["Enums"]["app_role"];

export interface SessionRule {
  /** Maximum lifetime since the last full authentication, in seconds. */
  maxAgeSeconds: number;
  /** Maximum inactivity, in seconds; null = no inactivity limit. */
  idleSeconds: number | null;
  /** Second factor (TOTP, aal2) required. */
  requiresAal2: boolean;
}

const HOUR = 3600;
const DAY = 24 * HOUR;

export const sessionRules = {
  participant: { maxAgeSeconds: 30 * DAY, idleSeconds: null, requiresAal2: false },
  door_agent: { maxAgeSeconds: 2 * DAY, idleSeconds: null, requiresAal2: false },
  event_manager: { maxAgeSeconds: 12 * HOUR, idleSeconds: 30 * 60, requiresAal2: true },
  document_verifier: { maxAgeSeconds: 12 * HOUR, idleSeconds: 30 * 60, requiresAal2: true },
  communication: { maxAgeSeconds: 12 * HOUR, idleSeconds: 30 * 60, requiresAal2: true },
  finance: { maxAgeSeconds: 8 * HOUR, idleSeconds: 15 * 60, requiresAal2: true },
  platform_admin: { maxAgeSeconds: 8 * HOUR, idleSeconds: 15 * 60, requiresAal2: true },
} as const satisfies Record<AppRole, SessionRule>;

/** The strictest rule among the roles a person holds (a finance member who is also a participant gets 8 h / 15 min). */
export function strictestRule(roles: readonly AppRole[]): SessionRule {
  const rules = roles.length ? roles.map((role) => sessionRules[role]) : [sessionRules.participant];
  return {
    maxAgeSeconds: Math.min(...rules.map((r) => r.maxAgeSeconds)),
    idleSeconds: rules.reduce<number | null>(
      (min, r) => (r.idleSeconds === null ? min : min === null ? r.idleSeconds : Math.min(min, r.idleSeconds)),
      null,
    ),
    requiresAal2: rules.some((r) => r.requiresAal2),
  };
}

export type SessionVerdict = { ok: true } | { ok: false; reason: "expired" | "idle" };

/**
 * @param authenticatedAt last full authentication (latest `amr` timestamp), epoch seconds
 * @param lastActivityAt last request seen (signed cookie), epoch seconds, or null if unknown
 */
export function checkSession(
  rule: SessionRule,
  authenticatedAt: number,
  lastActivityAt: number | null,
  nowSeconds: number,
): SessionVerdict {
  if (nowSeconds - authenticatedAt > rule.maxAgeSeconds) return { ok: false, reason: "expired" };
  // Signing in IS activity: an activity stamp older than the authentication (left over from a previous session)
  // must not end the new session. Without this, a staff member who came back after the idle delay was signed out
  // right after entering the TOTP code and had to type it a second time.
  const lastSeen = lastActivityAt === null ? null : Math.max(lastActivityAt, authenticatedAt);
  if (rule.idleSeconds !== null && lastSeen !== null && nowSeconds - lastSeen > rule.idleSeconds) {
    return { ok: false, reason: "idle" };
  }
  return { ok: true };
}

/**
 * The last activity to judge a session by. A role with an inactivity limit never gets "unknown means fine": without a
 * readable signed cookie the session counts as idle since it was opened (X1-05). A role without limit needs none.
 */
export function effectiveLastActivity(
  rule: SessionRule,
  cookieActivity: number | null,
  authenticatedAt: number,
): number | null {
  if (rule.idleSeconds === null) return null;
  return cookieActivity ?? authenticatedAt;
}

/** Recent authentication required for critical actions (refund, role change): 5 minutes. */
export const REAUTH_WINDOW_SECONDS = 5 * 60;

export function isRecentAuthentication(authenticatedAt: number, nowSeconds: number): boolean {
  return nowSeconds - authenticatedAt <= REAUTH_WINDOW_SECONDS;
}
