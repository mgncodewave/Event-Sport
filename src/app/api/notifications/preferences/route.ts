import { z } from "zod";
import { criticalCategories, categoryLabels, type NotificationCategory } from "@/messages/notification-catalog";
import { AppError } from "@/lib/errors";
import { route } from "@/lib/api/handler";
import { requireUser } from "@/server/auth/guards";

const categories = Object.keys(categoryLabels) as [NotificationCategory, ...NotificationCategory[]];
const schema = z.object({ category: z.enum(categories), inApp: z.boolean(), email: z.boolean() });

/** Switches a category on or off per channel. Critical categories (security, money) cannot be switched off. */
export function PUT(request: Request) {
  return route({ name: "notifications_prefs", body: schema }, async ({ body }) => {
    const { supabase, userId } = await requireUser();
    if (criticalCategories.includes(body.category)) throw new AppError("VALIDATION");
    // The app's role may only change the two switches, so an upsert (which rewrites every column) is not allowed:
    // update first, insert when the person has no row yet for this category.
    const now = new Date().toISOString();
    const updated = await supabase
      .from("notification_channel_preferences")
      .update({ in_app: body.inApp, email: body.email, updated_at: now })
      .eq("profile_id", userId)
      .eq("category", body.category)
      .select("category");
    let error = updated.error;
    if (!error && (updated.data?.length ?? 0) === 0) {
      error = (
        await supabase.from("notification_channel_preferences").insert({
          profile_id: userId,
          category: body.category,
          in_app: body.inApp,
          email: body.email,
        })
      ).error;
    }
    if (error) throw new AppError("ERREUR_INTERNE");
    return { ok: true };
  })(request);
}
