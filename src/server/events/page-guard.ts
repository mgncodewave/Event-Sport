import "server-only";
import { redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import type { AppRole } from "@/lib/session-policy";
import { requireRole, type AuthContext } from "@/server/auth/guards";

/** Staff roles that may read events in the back-office (doc 01 §2 matrix: everybody reads the event). */
export const READ_ROLES = ["event_manager", "platform_admin", "finance", "document_verifier", "communication"] as const;
/** Roles that write events. The database re-checks with RLS (`can_manage_event`). */
export const MANAGE_ROLES = ["event_manager", "platform_admin"] as const;

/** Page guard: sends people without access to the staff login with the right reason (never a blank error page). */
export async function guardStaffPage(
  roles: readonly AppRole[],
  scope: { eventId?: string } = {},
): Promise<AuthContext> {
  return requireRole(roles, scope).catch((error: unknown) => {
    if (error instanceof AppError) {
      redirect(`/staff/connexion?raison=${error.code === "INTERDIT" ? "acces" : "second_facteur"}`);
    }
    throw error;
  });
}

export function canManageEvent(context: AuthContext, eventId: string): boolean {
  return context.roles.some(
    (grant) =>
      (MANAGE_ROLES as readonly AppRole[]).includes(grant.role) &&
      (grant.eventId === null || grant.eventId === eventId),
  );
}

/** Creating or duplicating an event is an organisation-wide right. */
export function canCreateEvents(context: AuthContext): boolean {
  return context.roles.some(
    (grant) => (MANAGE_ROLES as readonly AppRole[]).includes(grant.role) && grant.eventId === null,
  );
}
