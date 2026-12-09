import { route } from "@/lib/api/handler";
import { requireRecentAuthentication, requireRole } from "@/server/auth/guards";
import { accountAction } from "@/server/accounts/schemas";
import { runAccountAction } from "@/server/accounts/service";

/** Staff account management (S24): platform admins only, recent sign-in required; the rules live in the database. */
export const POST = route({ name: "staff_accounts", body: accountAction }, async ({ body }) => {
  const context = await requireRole(["platform_admin"]);
  requireRecentAuthentication(context);
  await runAccountAction(context.supabase, body);
  return { ok: true as const };
});
