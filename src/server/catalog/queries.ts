import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabaseAnonClient } from "@/lib/supabase/anon";
import type { PublicCategory, PublicEvent, PublicEventDetail, PublicStats } from "@/features/catalog/types";
import { CATALOG_TAG } from "./tags";

/**
 * Reads of the public site. Each one is a shared cache entry (no visitor data), short on purpose: the page shows
 * a registration window and seats left, so it must follow the database within about a minute. Organizer actions
 * expire the tag at once. Dates stay ISO strings: the cache stores plain JSON.
 *
 * Public events are few (one organization): the whole list is loaded and filtered in memory (pure, tested code)
 * instead of one cache entry per search text. The cap protects the response size, not a real limit.
 */
const MAX_EVENTS = 150;

const EVENT_COLUMNS =
  "id, slug, name, sport, description, venue, venue_map_url, cover_image_path, registration_opens_at, registration_closes_at, registration_override_until, age_reference_mode, refund_cutoff_days, refund_before_cutoff, refund_after_cutoff, refund_medical_exception";

function fail(what: string, error: { code?: string } | null): never {
  throw new Error(`${what}_failed:${error?.code ?? "unknown"}`);
}

/** Every published event with its sessions, categories and seats left. */
export async function loadCatalog(): Promise<PublicEvent[]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  cacheTag(CATALOG_TAG);

  const supabase = createSupabaseAnonClient();
  const [events, sessions, categories, places] = await Promise.all([
    supabase
      .from("events")
      .select(EVENT_COLUMNS)
      .eq("status", "public")
      .order("created_at", { ascending: false })
      .limit(MAX_EVENTS),
    supabase
      .from("event_sessions")
      .select("id, event_id, name, starts_at, ends_at, position")
      .order("starts_at")
      .limit(2000),
    supabase
      .from("categories")
      .select("id, event_id, label, age_min, age_max, sex, level, quota, price_fcfa, registration_deadline, position")
      .order("position")
      .limit(2000),
    supabase.from("category_places").select("category_id, taken, remaining").limit(2000),
  ]);
  if (events.error) fail("catalog_events", events.error);
  if (sessions.error) fail("catalog_sessions", sessions.error);
  if (categories.error) fail("catalog_categories", categories.error);
  if (places.error) fail("catalog_places", places.error);

  const placesById = new Map((places.data ?? []).map((p) => [p.category_id, p]));
  return (events.data ?? []).map((event): PublicEvent => {
    const own = (categories.data ?? []).filter((c) => c.event_id === event.id);
    return {
      id: event.id,
      slug: event.slug,
      name: event.name,
      sport: event.sport,
      description: event.description,
      venue: event.venue,
      venueMapUrl: event.venue_map_url,
      coverImagePath: event.cover_image_path,
      registrationOpensAt: event.registration_opens_at,
      registrationClosesAt: event.registration_closes_at,
      registrationOverrideUntil: event.registration_override_until,
      ageReferenceMode: event.age_reference_mode,
      refund: {
        cutoffDays: event.refund_cutoff_days,
        beforeCutoff: event.refund_before_cutoff,
        afterCutoff: event.refund_after_cutoff,
        medicalException: event.refund_medical_exception,
      },
      sessions: (sessions.data ?? [])
        .filter((s) => s.event_id === event.id)
        .map((s) => ({ id: s.id, name: s.name, startsAt: s.starts_at, endsAt: s.ends_at })),
      categories: own.map((c): PublicCategory => {
        const place = placesById.get(c.id);
        return {
          id: c.id,
          label: c.label,
          ageMin: c.age_min,
          ageMax: c.age_max,
          sex: c.sex,
          level: c.level,
          quota: c.quota,
          taken: place?.taken ?? 0,
          remaining: place?.remaining ?? c.quota,
          priceFcfa: c.price_fcfa,
          registrationDeadline: c.registration_deadline,
        };
      }),
    };
  });
}

/** Required documents and active rules of one published event (the event page only). */
export async function loadEventDetail(eventId: string): Promise<PublicEventDetail> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  cacheTag(CATALOG_TAG);

  const supabase = createSupabaseAnonClient();
  const [documents, rules] = await Promise.all([
    supabase.from("required_documents").select("category_id, type, applies_to").eq("event_id", eventId),
    supabase.from("event_rules").select("version, body").eq("event_id", eventId).eq("is_active", true).maybeSingle(),
  ]);
  if (documents.error) fail("detail_documents", documents.error);
  if (rules.error) fail("detail_rules", rules.error);
  return {
    documents: (documents.data ?? []).map((d) => ({
      categoryId: d.category_id,
      type: d.type,
      appliesTo: d.applies_to,
    })),
    rules: rules.data ? { version: rules.data.version, body: rules.data.body } : null,
  };
}

/** Counters of the home page, counted by the database. All zeros when the call returns nothing. */
export async function loadPublicStats(): Promise<PublicStats> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  cacheTag(CATALOG_TAG);

  const supabase = createSupabaseAnonClient();
  const { data, error } = await supabase.rpc("public_stats");
  if (error) fail("public_stats", error);
  const row = data?.[0];
  return {
    eventsPublished: row?.events_published ?? 0,
    eventsOpen: row?.events_open ?? 0,
    sports: row?.sports ?? 0,
    participants: row?.participants ?? 0,
  };
}
