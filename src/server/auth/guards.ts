import "server-only";
import { cookies } from "next/headers";
import { ACTIVITY_COOKIE, readActivity } from "@/lib/activity-cookie";
import { AppError } from "@/lib/errors";
import {
  checkSession,
  effectiveLastActivity,
  isRecentAuthentication,
  strictestRule,
  type AppRole,
} from "@/lib/session-policy";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { authenticatedAt, isAal2, type VerifiedClaims } from "./claims";

export interface RoleGrant {
  role: AppRole;
  organizationId: string;
  eventId: string | null;
}

export interface AuthContext {
  userId: string;
  aal2: boolean;
  authenticatedAt: number;
  roles: RoleGrant[];
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
}

/**
 * Guards used by every route and server action (doc 09 §6.4: never trust the interface alone).
 * RLS re-checks the same rules in the database.
 */
export async function getAuthContext(): Promise<AuthContext | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims) return null;
  const claims = data.claims as VerifiedClaims;
  const at = authenticatedAt(claims);
  if (at === null) return null;

  const { data: grants } = await supabase.rpc("my_roles");
  const roles: RoleGrant[] = (grants ?? []).map((g) => ({
    role: g.role,
    organizationId: g.organization_id,
    eventId: g.event_id,
  }));
  const rule = strictestRule(roles.map((g) => g.role));
  const now = Math.floor(Date.now() / 1000);
  // Staff roles also have an inactivity limit (15 or 30 min). The proxy renews the signed cookie on the staff console;
  // every other route reads it here, so that a forgotten workstation does not stay usable on the document routes (X1-05).
  let lastActivity: number | null = null;
  if (rule.idleSeconds !== null) {
    const secret = process.env.SESSION_ACTIVITY_SECRET;
    if (!secret) return null; // no way to check: closed, as the proxy does
    const cookie = (await cookies()).get(ACTIVITY_COOKIE)?.value;
    lastActivity = effectiveLastActivity(rule, await readActivity(secret, cookie), at);
  }
  if (!checkSession(rule, at, lastActivity, now).ok) return null;

  return { userId: claims.sub, aal2: isAal2(claims), authenticatedAt: at, roles, supabase };
}

export async function requireUser(): Promise<AuthContext> {
  const context = await getAuthContext();
  if (!context) throw new AppError("NON_AUTHENTIFIE");
  return context;
}

/** Staff areas: TOTP (aal2) required. A staff member who has not passed TOTP has no active role (RLS too). */
export async function requireAal2(): Promise<AuthContext> {
  const context = await requireUser();
  if (!context.aal2) throw new AppError("SECOND_FACTEUR_REQUIS");
  return context;
}

export async function requireRole(
  roles: readonly AppRole[],
  scope: { organizationId?: string; eventId?: string } = {},
): Promise<AuthContext> {
  const context = await requireUser();
  const matches = context.roles.some(
    (grant) =>
      roles.includes(grant.role) &&
      (!scope.organizationId || grant.organizationId === scope.organizationId) &&
      (!scope.eventId || grant.eventId === null || grant.eventId === scope.eventId),
  );
  if (!matches) {
    // A staff member at aal1 gets no role from my_roles(): ask for the second factor rather than "forbidden".
    const { data: hasStaff } = await context.supabase.rpc("has_staff_grant");
    if (hasStaff && !context.aal2) throw new AppError("SECOND_FACTEUR_REQUIS");
    // E3: a staff member without a verified address has no role either (database rule); say why, still a 403.
    if (hasStaff && !(await emailVerified(context)))
      throw new AppError("INTERDIT", { fields: { email: "unverified" } });
    throw new AppError("INTERDIT");
  }
  return context;
}

/** Verified address, or the grace given to the accounts that existed before E3 (same rule as the database). */
export async function emailVerified(context: Pick<AuthContext, "supabase">): Promise<boolean> {
  const { data } = await context.supabase.rpc("my_email_status");
  return Boolean(data?.[0]?.verified || data?.[0]?.grace_until);
}

/** Critical actions (refund, role change): last authentication less than 5 minutes ago (doc 09 §6.3). */
export function requireRecentAuthentication(context: AuthContext): void {
  if (!isRecentAuthentication(context.authenticatedAt, Math.floor(Date.now() / 1000))) {
    throw new AppError("REAUTHENTIFICATION_REQUISE");
  }
}
