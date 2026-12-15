"use client";

import dynamic from "next/dynamic";

/**
 * The bell brings the Supabase client, Realtime and the side panel (about 110 KB). It is split out of the page so a
 * visitor, who never sees it, does not download it, and a signed-in account gets it after the first paint. The empty
 * round box keeps the header from shifting when the bell arrives.
 */
const NotificationBell = dynamic(() => import("./notification-bell").then((m) => m.NotificationBell), {
  loading: () => <span aria-hidden className="block size-11 shrink-0" />,
});

export function BellLoader(props: { profileId: string; initialUnread: number }) {
  return <NotificationBell {...props} />;
}
