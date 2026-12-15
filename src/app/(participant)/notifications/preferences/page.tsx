import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { notificationCategories, type NotificationCategory } from "@/features/notifications/categories";
import { PreferencesForm, type PreferenceRow } from "@/features/notifications/preferences-form";
import { getAuthContext } from "@/server/auth/guards";
import { sec_notifications } from "@/messages/sections/notifications";

const messages = { notifications: sec_notifications } as const;
const t = messages.notifications.preferences;

export const metadata: Metadata = { title: t.title, robots: { index: false } };
export const instant = false;

/** Which messages arrive in the account and by e-mail, per category. No row in the database means "everything on". */
export default async function NotificationPreferencesPage() {
  const context = await getAuthContext();
  if (!context) redirect("/connexion?suite=/notifications/preferences");
  const { data } = await context.supabase.from("notification_channel_preferences").select("category, in_app, email");
  const stored = new Map((data ?? []).map((row) => [row.category, row]));
  const staff = context.roles.length > 0;
  const admin = context.roles.some((grant) => grant.role === "platform_admin");
  const visible = notificationCategories.filter(
    (category: NotificationCategory) => (category !== "organizer" || staff) && (category !== "admin" || admin),
  );
  const rows: PreferenceRow[] = visible.map((category) => ({
    category,
    inApp: stored.get(category)?.in_app ?? true,
    email: stored.get(category)?.email ?? true,
  }));
  return (
    <PageShell title={t.title} lead={t.lead} width="narrow" back={{ href: "/notifications", label: t.back }}>
      <PreferencesForm initial={rows} />
    </PageShell>
  );
}
