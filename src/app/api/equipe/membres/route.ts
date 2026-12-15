import { route } from "@/lib/api/handler";
import { requireRecentAuthentication, requireRole } from "@/server/auth/guards";
import { teamAction } from "@/server/team/schemas";
import { runTeamAction } from "@/server/team/service";

/** Team of an organization (organizer space): its event managers, recent sign-in required; the rules live in the database. */
export const POST = route({ name: "org_team", body: teamAction }, async ({ body }) => {
  const context = await requireRole(["event_manager"]);
  requireRecentAuthentication(context);
  return runTeamAction(context.supabase, body);
});
