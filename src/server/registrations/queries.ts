import "server-only";
import { isSlug } from "@/features/catalog/share";
import { log } from "@/lib/log";
import { toFile, type RegistrationFile, type StartOption } from "@/features/registrations/types";
import { isActive } from "@/features/registrations/status";
import type { AuthContext } from "@/server/auth/guards";

type Supabase = AuthContext["supabase"];

/** Every registration of the account and of the people it manages (the database filters: T05). Newest first. */
export async function loadMyRegistrations(supabase: Supabase): Promise<RegistrationFile[]> {
  const { data, error } = await supabase.rpc("my_registrations");
  if (error) {
    log.error("registrations_list_failed", { reason: error.code ?? "unknown" });
    throw new Error("registrations_list_failed");
  }
  return (data ?? []).map(toFile);
}

/** One registration, or null when it does not exist or is not the caller's: the two cases look the same. */
export async function loadRegistration(supabase: Supabase, id: string): Promise<RegistrationFile | null> {
  const { data, error } = await supabase.rpc("my_registrations", { p_registration_id: id });
  if (error) {
    log.error("registration_read_failed", { reason: error.code ?? "unknown" });
    throw new Error("registration_read_failed");
  }
  const row = data?.[0];
  return row ? toFile(row) : null;
}

/** The health note the owner typed (null when none). Read apart: it never travels with the list above. */
export async function loadHealthNote(supabase: Supabase, id: string): Promise<string> {
  const { data } = await supabase.rpc("my_registration_health", { p_registration_id: id });
  return data ?? "";
}

export interface RegistrableEvent {
  id: string;
  name: string;
  slug: string;
  /** The window of the event is open right now (RG-06), read from the database clock, never from a cache. */
  open: boolean;
}

/**
 * The event behind a registration link, read live: the public catalog is cached for a minute, which is right for a
 * showcase and wrong for the screen where a seat is taken. Only published events can be registered for.
 */
export async function loadRegistrableEvent(supabase: Supabase, slug: string): Promise<RegistrableEvent | null> {
  if (!isSlug(slug)) return null; // a slug that cannot exist is never looked up
  const { data: event } = await supabase
    .from("events")
    .select("id, name, slug")
    .eq("slug", slug)
    .eq("status", "public")
    .maybeSingle();
  if (!event) return null;
  const { data: state } = await supabase.rpc("event_registration_state", { p_event_id: event.id });
  return { id: event.id, name: event.name, slug: event.slug, open: state === "open" };
}

export interface StartData {
  /** False while the account has no complete profile: nobody can be registered before that. */
  profileComplete: boolean;
  options: StartOption[];
}

/**
 * Who can be registered for an event from this account, and in which categories. Eligibility, seats left and price
 * come from the database (`eligible_categories`): the page never computes a category itself (SEC-05).
 */
export async function loadStartData(supabase: Supabase, userId: string, eventId: string): Promise<StartData> {
  const columns = "id, first_name, last_name, birth_date, profile_id";
  const { data: found } = await supabase.from("participants").select(columns).order("created_at");
  let participants = found ?? [];
  if (!participants.some((p) => p.profile_id === userId)) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("first_name, last_name, birth_date, sex")
      .eq("id", userId)
      .single();
    const complete = Boolean(profile?.first_name && profile.last_name && profile.birth_date && profile.sex);
    if (!complete) return { profileComplete: false, options: [] };
    const ensured = await supabase.rpc("ensure_self_participant");
    if (ensured.error || !ensured.data) {
      log.warn("ensure_self_participant_failed", { reason: ensured.error?.code ?? "no_row" });
    } else {
      // Read the new row by its id, not the whole list again: Next.js answers a second identical GET of the same
      // render from memory, so the list would come back without it (found by the e2e test of a first visit).
      const { data: self } = await supabase.from("participants").select(columns).eq("id", ensured.data).maybeSingle();
      if (self) participants = [self, ...participants];
    }
  }

  const files = await loadMyRegistrations(supabase);
  const options = await Promise.all(
    participants.map(async (p): Promise<StartOption> => {
      const { data, error } = await supabase.rpc("eligible_categories", {
        p_event_id: eventId,
        p_participant_id: p.id,
      });
      if (error) log.warn("eligible_categories_failed", { reason: error.code ?? "unknown" });
      const rows = data ?? [];
      const existing = files.find((f) => f.participant.id === p.id && f.event.id === eventId && isActive(f.status));
      const isMinor = p.profile_id === null;
      return {
        participantId: p.id,
        firstName: p.first_name,
        lastName: p.last_name,
        isMinor,
        isSelf: p.profile_id === userId,
        age: rows[0]?.age ?? null,
        categories: rows.map((c) => ({
          id: c.category_id,
          label: c.label,
          priceFcfa: c.price_fcfa,
          remaining: c.remaining,
          isOpen: c.is_open,
        })),
        existing: existing
          ? { id: existing.id, status: existing.effectiveStatus, categoryId: existing.category.id }
          : null,
      };
    }),
  );
  // The account's own file first, then the children by name.
  options.sort((a, b) => Number(b.isSelf) - Number(a.isSelf) || a.firstName.localeCompare(b.firstName, "fr"));
  return { profileComplete: true, options };
}
