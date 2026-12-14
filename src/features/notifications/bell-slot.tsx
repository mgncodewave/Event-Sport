import { createSupabaseServerClient } from "@/lib/supabase/server";
import { NotificationBell } from "./notification-bell";

/** Server part of the bell: nothing for a visitor; the unread count of the account otherwise (one head request, RLS). */
export async function NotificationBellSlot() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const profileId = data?.claims?.sub;
  if (!profileId) return null;
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .is("read_at", null);
  return <NotificationBell profileId={profileId} initialUnread={count ?? 0} />;
}
