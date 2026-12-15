import type { Metadata } from "next";
import { Settings } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageShell } from "@/components/app/page-shell";
import { Button } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/layout";
import { groupByDay } from "@/features/notifications/catalog";
import { MarkAllRead } from "@/features/notifications/mark-all-read";
import { NotificationList } from "@/features/notifications/notification-list";
import { getAuthContext } from "@/server/auth/guards";
import { sec_notifications } from "@/messages/sections/notifications";

const messages = { notifications: sec_notifications } as const;

const t = messages.notifications;
const PAGE_SIZE = 20;

export const metadata: Metadata = { title: t.page.title, robots: { index: false } };
export const instant = false;

/** Every notification of the account, newest first, 20 per page. */
export default async function NotificationsPage({ searchParams }: PageProps<"/notifications">) {
  const context = await getAuthContext();
  if (!context) redirect("/connexion?suite=/notifications");
  const raw = Number((await searchParams).page);
  const page = Number.isInteger(raw) && raw > 1 && raw < 10_000 ? raw : 1;
  const from = (page - 1) * PAGE_SIZE;
  // One more row than shown tells whether an older page exists.
  const { data, error } = await context.supabase
    .from("notifications")
    .select("id, kind, payload, created_at, read_at")
    .order("created_at", { ascending: false })
    .range(from, from + PAGE_SIZE);
  const rows = data ?? [];
  const hasOlder = rows.length > PAGE_SIZE;
  const shown = rows.slice(0, PAGE_SIZE);
  const anyUnread = shown.some((row) => row.read_at === null);

  return (
    <PageShell
      title={t.page.title}
      lead={t.page.lead}
      width="page"
      actions={
        <Button asChild variant="light" size="sm">
          <Link href="/notifications/preferences">
            <Settings aria-hidden className="size-4" />
            {t.settings}
          </Link>
        </Button>
      }
    >
      {error ? (
        <Card role="alert">{t.error}</Card>
      ) : shown.length === 0 ? (
        <EmptyState title={t.emptyTitle} description={t.emptyText} />
      ) : (
        <Card className="flex flex-col gap-4">
          {anyUnread && <MarkAllRead />}
          <NotificationList groups={groupByDay(shown)} />
        </Card>
      )}
      {(page > 1 || hasOlder) && (
        <nav aria-label={t.page.pageOf(page)} className="flex flex-wrap items-center justify-between gap-3">
          {page > 1 ? (
            <Button asChild variant="secondary" size="sm">
              <Link href={page === 2 ? "/notifications" : `/notifications?page=${page - 1}`}>{t.page.previous}</Link>
            </Button>
          ) : (
            <span />
          )}
          <span className="text-sm text-muted">{t.page.pageOf(page)}</span>
          {hasOlder ? (
            <Button asChild variant="secondary" size="sm">
              <Link href={`/notifications?page=${page + 1}`}>{t.page.next}</Link>
            </Button>
          ) : (
            <span />
          )}
        </nav>
      )}
    </PageShell>
  );
}
