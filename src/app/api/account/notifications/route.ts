import { z } from "zod";
import { route } from "@/lib/api/handler";
import { AppError } from "@/lib/errors";
import { mandatoryCategories, notificationCategories } from "@/features/notifications/categories";
import { requireUser } from "@/server/auth/guards";

const body = z.object({
  preferences: z
    .array(z.object({ category: z.enum(notificationCategories), inApp: z.boolean(), email: z.boolean() }))
    .min(1)
    .max(notificationCategories.length),
});

/** Notification preferences of the account (lot E1). The database refuses to turn off security and payment messages. */
export const POST = route({ name: "account.notifications", body }, async ({ body }) => {
  const { supabase } = await requireUser();
  for (const item of body.preferences) {
    if (mandatoryCategories.includes(item.category)) continue; // always on, nothing to store
    const { error } = await supabase.rpc("set_notification_preference", {
      p_category: item.category,
      p_in_app: item.inApp,
      p_email: item.email,
    });
    if (error) throw new AppError("ERREUR_INTERNE");
  }
  return { saved: true };
});
