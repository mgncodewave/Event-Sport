"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

interface Item {
  id: number;
  title: string;
  body: string;
  href: string | null;
  createdAt: string;
  read: boolean;
}
interface Inbox {
  profileId: string;
  unread: number;
  items: Item[];
}

const POLL_MS = 60_000;

/**
 * The bell. Source of truth is /api/notifications, polled every 60 s while the tab is visible. A Realtime channel is
 * attached on top (loaded lazily, so the Supabase client stays out of the page's first bundle): when it works, a new
 * notification shows at once; when it does not, the polling still brings it within a minute.
 */
export function NotificationBell({ label = "Notifications" }: { label?: string }) {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [open, setOpen] = useState(false);
  const profileRef = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as Inbox;
      profileRef.current = data.profileId;
      setInbox(data);
    } catch {
      // Offline: keep what is shown.
    }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => void refresh(), 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const profileId = inbox?.profileId;
  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    let teardown: (() => void) | undefined;
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
    const start = async () => {
      try {
        const { createSupabaseBrowserClient } = await import("@/lib/supabase/browser");
        if (cancelled) return;
        const client = createSupabaseBrowserClient();
        const channel = client
          .channel(`notifications:${profileId}`)
          .on(
            "postgres_changes",
            { event: "INSERT", schema: "public", table: "notifications", filter: `profile_id=eq.${profileId}` },
            () => void refresh(),
          )
          .subscribe();
        teardown = () => void client.removeChannel(channel);
      } catch {
        // No Realtime: polling covers it.
      }
    };
    if (idle) idle(() => void start());
    else window.setTimeout(() => void start(), 2000);
    return () => {
      cancelled = true;
      teardown?.();
    };
  }, [profileId, refresh]);

  const markAll = async () => {
    await fetch("/api/notifications", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    void refresh();
  };

  const unread = inbox?.unread ?? 0;
  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="notification-panel"
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex size-11 items-center justify-center rounded-full border border-white/15 text-white/90 hover:border-lime hover:text-lime"
      >
        <Bell aria-hidden className="size-5" />
        <span className="sr-only">{unread > 0 ? `${label}, ${unread} non lue(s)` : label}</span>
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute -top-1 -right-1 grid min-w-5 place-items-center rounded-full bg-coral px-1 text-xs font-bold text-white"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div
          id="notification-panel"
          role="region"
          aria-label={label}
          className="absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-white/15 bg-ink p-3 text-white shadow-soft"
        >
          {(inbox?.items.length ?? 0) === 0 ? (
            <p className="p-3 text-sm text-white/85">Rien de nouveau pour le moment.</p>
          ) : (
            <ul className="flex max-h-96 flex-col gap-1 overflow-auto">
              {inbox?.items.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href ?? "/notifications"}
                    onClick={() => setOpen(false)}
                    className="flex min-h-11 flex-col rounded-xl p-3 hover:bg-white/8"
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      {!item.read && <span aria-hidden className="size-2 rounded-full bg-lime" />}
                      {item.title}
                    </span>
                    <span className="text-sm text-white/85">{item.body}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-sm">
            <button
              type="button"
              onClick={markAll}
              className="min-h-11 px-2 underline underline-offset-4 hover:text-lime"
            >
              Tout marquer comme lu
            </button>
            <Link
              href="/notifications"
              className="inline-flex min-h-11 items-center px-2 underline underline-offset-4 hover:text-lime"
            >
              Voir tout
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
