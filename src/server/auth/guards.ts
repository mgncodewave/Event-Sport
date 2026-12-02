import "server-only";
import { AppError } from "@/lib/errors";
import { checkSession, isRecentAuthentication, strictestRule, type AppRole } from "@/lib/session-policy";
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
  if (!checkSession(rule, at, null, Math.floor(Date.now() / 1000)).ok) return null;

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
    throw new AppError("INTERDIT");
  }
  return context;
}

/** Critical actions (refund, role change): last authentication less than 5 minutes ago (doc 09 §6.3). */
export function requireRecentAuthentication(context: AuthContext): void {
  if (!isRecentAuthentication(context.authenticatedAt, Math.floor(Date.now() / 1000))) {
    throw new AppError("REAUTHENTIFICATION_REQUISE");
  }
}
