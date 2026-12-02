import { z } from "zod";
import { route } from "@/lib/api/handler";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const body = z.object({ scope: z.enum(["local", "global"]).default("local") });

/** Sign out this device, or every device (M01-02, T04). "global" revokes all refresh tokens. */
export const POST = route({ name: "auth.signout", body }, async ({ body }) => {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: body.scope });
  return { signedOut: true, scope: body.scope };
});
