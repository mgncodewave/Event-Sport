import "server-only";
import type { AuthContext } from "@/server/auth/guards";

/** The name of an event, through the caller's rights: the desk and Finance pages need nothing more of the event. */
export async function loadEventName(
  supabase: AuthContext["supabase"],
  eventId: string,
): Promise<{ id: string; name: string; organizationId: string } | null> {
  const { data, error } = await supabase
    .from("events")
    .select("id, name, organization_id")
    .eq("id", eventId)
    .maybeSingle();
  if (error) throw new Error(`event_name_load_failed:${error.code}`);
  return data ? { id: data.id, name: data.name, organizationId: data.organization_id } : null;
}
