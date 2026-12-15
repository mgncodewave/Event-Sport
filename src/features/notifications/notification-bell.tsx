"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { Bell, Settings, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/layout";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { sec_notifications } from "@/messages/sections/notifications";
import { describeNotification, groupByDay, type NotificationRow, type NotificationView } from "./catalog";
import { NotificationList } from "./notification-list";

const messages = { notifications: sec_notifications } as const;

const t = messages.notifications;
const POLL_MS = 60_000;
const PANEL_SIZE = 20;

type Panel = { state: "idle" | "loading" | "error" | "offline" } | { state: "ready"; rows: NotificationRow[] };

/**
 * Bell of the signed-in header (lot E1): unread count, a side panel grouped by day, "mark all as read". New rows arrive
 * through Supabase Realtime (the RLS of the table keeps each account to its own rows); if the channel fails the count is
 * polled every 60 s. Nothing listens while the tab is hidden.
 */
export function NotificationBell({ profileId, initialUnread }: { profileId: string; initialUnread: number }) {
  const [unread, setUnread] = useState(initialUnread);
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>({ state: "idle" });
  const [announce, setAnnounce] = useState("");
  const clientRef = useRef<ReturnType<typeof createSupabaseBrowserClient> | null>(null);
  const client = useCallback(() => (clientRef.current ??= createSupabaseBrowserClient()), []);

  const refreshCount = useCallback(async () => {
    const { count, error } = await client()
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    if (!error && count !== null) setUnread(count);
  }, [client]);

  const load = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return setPanel({ state: "offline" });
    setPanel({ state: "loading" });
    const { data, error } = await client()
      .from("notifications")
      .select("id, kind, payload, created_at, read_at")
      .order("created_at", { ascending: false })
      .limit(PANEL_SIZE);
    setPanel(error ? { state: "error" } : { state: "ready", rows: data });
  }, [client]);

  useEffect(() => {
    const supabase = client();
    let channel: RealtimeChannel | null = null;
    let timer: number | undefined;
    const stopPolling = () => window.clearInterval(timer);
    const poll = () => {
      stopPolling();
      timer = window.setInterval(() => void refreshCount(), POLL_MS);
    };
    let active = true;
    const listen = async () => {
      if (document.hidden || channel) return;
      poll(); // until the channel confirms, the count is polled
      // The channel must carry the account's token, or Realtime sees an anonymous visitor and refuses the filter.
      const { data } = await supabase.auth.getSession();
      if (!active || document.hidden || channel) return;
      await supabase.realtime.setAuth(data.session?.access_token ?? null);
      if (!active || document.hidden || channel) return;
      const current = supabase
        .channel(`notifications:${profileId}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "notifications", filter: `profile_id=eq.${profileId}` },
          (change) => {
            const row = change.new as NotificationRow;
            setUnread((n) => n + 1);
            setAnnounce(t.newOne(describeNotification(row).title));
            setPanel((p) =>
              p.state === "ready" ? { state: "ready", rows: [row, ...p.rows].slice(0, PANEL_SIZE) } : p,
            );
          },
        )
        .subscribe((status) => {
          if (channel !== current) return; // closed by us
          if (status === "SUBSCRIBED") stopPolling();
          else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") poll();
        });
      channel = current;
    };
    const quiet = () => {
      const current = channel;
      channel = null;
      if (current) void supabase.removeChannel(current);
      stopPolling();
    };
    const onVisibility = () => {
      if (document.hidden) return quiet();
      void refreshCount();
      void listen();
    };
    void listen();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibility);
      quiet();
    };
  }, [client, profileId, refreshCount]);

  const markRead = useCallback(
    async (ids: number[] | "all") => {
      const at = new Date().toISOString();
      const query = client().from("notifications").update({ read_at: at }).is("read_at", null);
      const { error } = await (ids === "all" ? query : query.in("id", ids));
      if (error) return;
      setPanel((p) =>
        p.state === "ready"
          ? {
              state: "ready",
              rows: p.rows.map((r) => (ids === "all" || ids.includes(r.id) ? { ...r, read_at: r.read_at ?? at } : r)),
            }
          : p,
      );
      if (ids === "all") setUnread(0);
      else void refreshCount();
    },
    [client, refreshCount],
  );

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void load();
  };
  const onOpenItem = (item: NotificationView) => {
    if (item.unread) void markRead([item.id]);
    setOpen(false);
  };

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
      <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
        <DialogPrimitive.Trigger
          className="press relative grid size-11 shrink-0 place-items-center rounded-full text-white hover:bg-white/10"
          aria-label={`${t.bell}, ${unread > 9 ? t.unreadMany : t.unread(unread)}`}
          data-testid="notification-bell"
        >
          <Bell aria-hidden className="size-5" />
          {unread > 0 && (
            <span
              aria-hidden
              className="absolute top-0 right-0 grid min-w-5 place-items-center rounded-full bg-coral px-1 text-xs leading-5 font-bold text-night"
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </DialogPrimitive.Trigger>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="overlay-blur fixed inset-0 z-40" />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="sheet-grow fixed top-3 right-3 bottom-3 z-50 flex w-[min(26rem,calc(100vw-1.5rem))] origin-top-right flex-col rounded-card border border-white/15 bg-night text-white shadow-lift"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
              <DialogPrimitive.Title className="text-lg font-bold">{t.panelTitle}</DialogPrimitive.Title>
              <div className="flex items-center gap-1">
                <Link
                  href="/notifications/preferences"
                  onClick={() => setOpen(false)}
                  className="press grid size-11 place-items-center rounded-full hover:bg-white/10"
                  aria-label={t.settings}
                >
                  <Settings aria-hidden className="size-5" />
                </Link>
                <DialogPrimitive.Close
                  className="press grid size-11 place-items-center rounded-full hover:bg-white/10"
                  aria-label={t.close}
                >
                  <X aria-hidden className="size-5" />
                </DialogPrimitive.Close>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3" aria-busy={panel.state === "loading"}>
              <PanelBody panel={panel} onOpen={onOpenItem} onRetry={() => void load()} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-4 py-3">
              <Button variant="light" size="sm" disabled={unread === 0} onClick={() => void markRead("all")}>
                {t.markAll}
              </Button>
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="inline-flex min-h-11 items-center text-sm font-semibold text-lime underline-offset-4 hover:underline"
              >
                {t.seeAll}
              </Link>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}

function PanelBody({
  panel,
  onOpen,
  onRetry,
}: {
  panel: Panel;
  onOpen: (item: NotificationView) => void;
  onRetry: () => void;
}) {
  if (panel.state === "idle" || panel.state === "loading") {
    return (
      <div className="flex flex-col gap-2 px-2">
        <p className="sr-only">{t.loading}</p>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} onDark className="h-14" />
        ))}
      </div>
    );
  }
  if (panel.state === "error" || panel.state === "offline") {
    return (
      <div className="flex flex-col items-start gap-3 px-2" role="alert">
        <p>{panel.state === "offline" ? t.offline : t.error}</p>
        <Button variant="light" size="sm" onClick={onRetry}>
          {t.retry}
        </Button>
      </div>
    );
  }
  if (panel.state !== "ready") return null;
  if (panel.rows.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
        <span aria-hidden className="grid size-14 place-items-center rounded-full bg-white/8">
          <Bell className="size-6 text-lime" />
        </span>
        <p className="font-bold">{t.emptyTitle}</p>
        <p className="text-sm text-white/75">{t.emptyText}</p>
      </div>
    );
  }
  return <NotificationList dark groups={groupByDay(panel.rows)} onOpen={onOpen} />;
}
