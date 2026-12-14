import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { Card, EmptyState } from "@/components/ui/layout";
import { PreferencesForm } from "@/features/notifications/preferences-form";
import { categoryLabels, criticalCategories, type NotificationCategory } from "@/messages/notification-catalog";
import { getAuthContext } from "@/server/auth/guards";
import { loadInbox } from "@/server/notifications/inbox";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };
export const instant = false;

/** Notification centre: the whole list and the per-category settings. */
export default async function NotificationsPage() {
  const context = await getAuthContext();
  if (!context) redirect("/connexion?suite=/notifications");
  const { supabase, userId } = context;
  const [inbox, { data: prefs }] = await Promise.all([
    loadInbox(supabase, userId, 50),
    supabase.from("notification_channel_preferences").select("category, in_app, email"),
  ]);
  const byCategory = new Map((prefs ?? []).map((p) => [p.category, p]));
  const rows = (Object.keys(categoryLabels) as NotificationCategory[]).map((category) => ({
    category,
    label: categoryLabels[category].label,
    hint: categoryLabels[category].hint,
    critical: criticalCategories.includes(category),
    inApp: byCategory.get(category)?.in_app ?? true,
    email: byCategory.get(category)?.email ?? true,
  }));
  const dateFormat = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Libreville",
  });
  return (
    <PageShell title="Notifications" lead="Ce qui s'est passé sur tes inscriptions et tes paiements." width="page">
      <div className="flex flex-col gap-8">
        <section aria-labelledby="liste" className="flex flex-col gap-3">
          <h2 id="liste" className="text-xl font-semibold">
            Récentes
          </h2>
          {inbox.items.length === 0 ? (
            <EmptyState title="Rien de nouveau" description="Les messages importants apparaîtront ici." />
          ) : (
            <ul className="flex flex-col gap-2">
              {inbox.items.map((item) => (
                <li key={item.id}>
                  <Card>
                    <Link href={item.href ?? "/inscriptions"} className="flex flex-col gap-1">
                      <span className="font-semibold">
                        {!item.read && <span className="mr-2 text-sm font-bold text-forest">Nouveau</span>}
                        {item.title}
                      </span>
                      <span>{item.body}</span>
                      <span className="text-sm text-muted">{dateFormat.format(new Date(item.createdAt))}</span>
                    </Link>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="reglages" className="flex flex-col gap-3">
          <h2 id="reglages" className="text-xl font-semibold">
            Réglages
          </h2>
          <PreferencesForm rows={rows} />
        </section>
      </div>
    </PageShell>
  );
}
