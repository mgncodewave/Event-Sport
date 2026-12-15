"use client";

import { Bell } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { sec_notifications } from "@/messages/sections/notifications";

const t = sec_notifications;

/**
 * The bell brings the Supabase client, Realtime and the side panel (about 110 KB). It is split out of the page so a
 * visitor, who never sees it, does not download it. A signed-in account first gets a plain link to the notifications
 * page showing the count from the server; the live bell replaces it once the browser is idle, so the page is usable
 * before that code is downloaded and run (E6, Lighthouse: TBT of the registration page).
 */
const NotificationBell = dynamic(() => import("./notification-bell").then((m) => m.NotificationBell), {
  loading: () => <span aria-hidden className="block size-11 shrink-0" />,
});

export function BellLoader(props: { profileId: string; initialUnread: number }) {
  const [live, setLive] = useState(false);
  useEffect(() => {
    const start = () => setLive(true);
    // Older Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(start, { timeout: 3000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 1500);
    return () => clearTimeout(id);
  }, []);
  if (live) return <NotificationBell {...props} />;
  const unread = props.initialUnread;
  return (
    <Link
      href="/notifications"
      className="press relative grid size-11 shrink-0 place-items-center rounded-full text-white hover:bg-white/10"
      aria-label={`${t.bell}, ${unread > 9 ? t.unreadMany : t.unread(unread)}`}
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
    </Link>
  );
}
