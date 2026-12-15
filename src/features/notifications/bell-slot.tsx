import { Bell } from "lucide-react";
import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sec_notifications } from "@/messages/sections/notifications";
import { BellLoader } from "./bell-loader";

const t = sec_notifications;

/**
 * Server part of the bell: nothing for a visitor; the unread count of the account otherwise (one head request, RLS).
 * The plain link shown until the live bell loads is rendered here, so its text and icon add nothing to the page's
 * JavaScript.
 */
export async function NotificationBellSlot() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const profileId = data?.claims?.sub;
  if (!profileId) return null;
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  const unread = count ?? 0;
  return (
    <BellLoader profileId={profileId} initialUnread={unread}>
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
    </BellLoader>
  );
}
