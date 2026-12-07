import { cookies } from "next/headers";
import { z } from "zod";
import { ACTIVITY_COOKIE } from "@/lib/activity-cookie";
import { route } from "@/lib/api/handler";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const body = z.object({ scope: z.enum(["local", "global"]).default("local") });

/** Sign out this device, or every device (M01-02, T04). "global" revokes all refresh tokens. */
export const POST = route({ name: "auth.signout", body }, async ({ body }) => {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: body.scope });
  // The staff inactivity stamp belongs to the session that just ended.
  (await cookies()).delete(ACTIVITY_COOKIE);
  return { signedOut: true, scope: body.scope };
});
