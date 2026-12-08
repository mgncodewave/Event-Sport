import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { requireUser } from "@/server/auth/guards";

const body = z.object({ granted: z.boolean() });

/**
 * Promotional messages (RG-16): the account gives or withdraws its consent in one call. Service messages (confirmation,
 * ticket, change) are never concerned. No promotion is sent in the MVP; the rule is already enforced where messages queue.
 */
export const POST = route({ name: "account.promotions", body }, async ({ body }) => {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("set_promotional_consent", { p_granted: body.granted });
  if (error) throw new AppError("ERREUR_INTERNE");
  return { granted: body.granted };
});
