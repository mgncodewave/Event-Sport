"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";

/**
 * The bell brings the Supabase client, Realtime and the side panel (about 110 KB). It is split out of the page so a
 * visitor, who never sees it, does not download it. A signed-in account first sees `children`, a plain link to the
 * notifications page rendered by the server; the live bell replaces it once the browser is idle, so the page is usable
 * before that code is downloaded and run (E6, Lighthouse: TBT of the registration page).
 */
const NotificationBell = dynamic(() => import("./notification-bell").then((m) => m.NotificationBell), {
  loading: () => <span aria-hidden className="block size-11 shrink-0" />,
});

export function BellLoader({ children, ...props }: { profileId: string; initialUnread: number; children: ReactNode }) {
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
  return live ? <NotificationBell {...props} /> : children;
}
