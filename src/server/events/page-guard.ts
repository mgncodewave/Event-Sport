import "server-only";
import { notFound, redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import type { AppRole } from "@/lib/session-policy";
import { getAuthContext, requireRole, type AuthContext } from "@/server/auth/guards";

/** Staff roles that may read events in the back-office (doc 01 §2 matrix: everybody reads the event). */
export const READ_ROLES = ["event_manager", "platform_admin", "finance", "document_verifier", "communication"] as const;
/** Roles that write events. The database re-checks with RLS (`can_manage_event`). */
export const MANAGE_ROLES = ["event_manager", "platform_admin"] as const;

/**
 * Page guard: sends people without access to the staff login with the right reason (never a blank error page).
 * A staff member who asks for an event outside their scope gets a 404: the page does not reveal that it exists.
 */
/** Why a staff page sent the person back to the sign-in page. */
export function staffReason(code: string): "acces" | "email" | "second_facteur" {
  if (code === "INTERDIT") return "acces";
  return code === "EMAIL_NON_VERIFIE" ? "email" : "second_facteur";
}

export async function guardStaffPage(
  roles: readonly AppRole[],
  scope: { eventId?: string } = {},
): Promise<AuthContext> {
  return requireRole(roles, scope).catch(async (error: unknown) => {
    if (!(error instanceof AppError)) throw error;
    if (error.code === "INTERDIT" && scope.eventId) {
      const context = await getAuthContext();
      if (context && context.roles.length > 0) notFound();
    }
    redirect(`/staff/connexion?raison=${staffReason(error.code)}`);
  });
}

export function canManageEvent(context: AuthContext, eventId: string): boolean {
  return context.roles.some(
    (grant) =>
      (MANAGE_ROLES as readonly AppRole[]).includes(grant.role) &&
      (grant.eventId === null || grant.eventId === eventId),
  );
}

/** Who decides on documents of one event: its verifiers, and its managers (from the third refusal, RG-14). */
export function canReviewDocuments(context: AuthContext, eventId: string): boolean {
  return context.roles.some(
    (grant) =>
      (grant.role === "document_verifier" || grant.role === "event_manager") &&
      (grant.eventId === null || grant.eventId === eventId),
  );
}

/** Who tends the cash desk of one event: its desk agents, Finance and its managers. */
export function canUseDesk(context: AuthContext, eventId: string): boolean {
  return context.roles.some(
    (grant) =>
      (grant.role === "door_agent" || grant.role === "finance" || grant.role === "event_manager") &&
      (grant.eventId === null || grant.eventId === eventId),
  );
}

/** Who opens the money pages of one event: Finance, and its managers (cash and limits only: the database filters the rest). */
export function canSeeMoney(context: AuthContext, eventId: string): boolean {
  return context.roles.some(
    (grant) =>
      (grant.role === "finance" || grant.role === "event_manager") &&
      (grant.eventId === null || grant.eventId === eventId),
  );
}

/** Creating or duplicating an event is an organisation-wide right. */
export function canCreateEvents(context: AuthContext): boolean {
  return context.roles.some(
    (grant) => (MANAGE_ROLES as readonly AppRole[]).includes(grant.role) && grant.eventId === null,
  );
}
