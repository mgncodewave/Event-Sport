import "server-only";
import {
  registrationState,
  isPublishBlocker,
  type EventStatus,
  type RegistrationState,
} from "@/features/events/status";
import type { CategoryRow, DocumentRow, EventRow, SessionRow } from "@/features/events/payloads";
import { hasRulesPlaceholders } from "@/features/events/defaults";
import type { AuthContext } from "@/server/auth/guards";

type Client = AuthContext["supabase"];

const EVENT_COLUMNS =
  "id, organization_id, name, slug, sport, description, venue, venue_map_url, cover_image_path, status, age_reference_mode, age_calculation, refund_cutoff_days, refund_before_cutoff, refund_after_cutoff, refund_medical_exception, registration_opens_at, registration_closes_at, registration_override_until, cancelled_at, created_at";

export interface EventListItem {
  id: string;
  name: string;
  slug: string;
  sport: string;
  status: EventStatus;
  firstStart: string | null;
  lastEnd: string | null;
  sessionsCount: number;
  registration: RegistrationState;
}

export interface EventListFilters {
  status?: EventStatus;
  /** Calendar days "YYYY-MM-DD" (Libreville): events with a session in the interval. */
  from?: string;
  to?: string;
}

/** Back-office list (RLS limits it to the events the caller may read). At most 200 events. */
export async function listEvents(supabase: Client, filters: EventListFilters = {}): Promise<EventListItem[]> {
  let query = supabase.from("events").select(EVENT_COLUMNS).order("created_at", { ascending: false }).limit(200);
  if (filters.status) query = query.eq("status", filters.status);
  const { data: events, error } = await query;
  if (error) throw new Error(`events_list_failed:${error.code}`);
  if (!events?.length) return [];

  const { data: sessions, error: sessionsError } = await supabase
    .from("event_sessions")
    .select("event_id, starts_at, ends_at")
    .in(
      "event_id",
      events.map((e) => e.id),
    );
  if (sessionsError) throw new Error(`sessions_list_failed:${sessionsError.code}`);

  const now = new Date();
  const items = events.map((event): EventListItem => {
    const own = (sessions ?? []).filter((s) => s.event_id === event.id);
    const starts = own.map((s) => s.starts_at).sort();
    const ends = own.map((s) => s.ends_at).sort();
    return {
      id: event.id,
      name: event.name,
      slug: event.slug,
      sport: event.sport,
      status: event.status,
      firstStart: starts[0] ?? null,
      lastEnd: ends[ends.length - 1] ?? null,
      sessionsCount: own.length,
      registration: registrationState(
        {
          status: event.status,
          registrationOpensAt: event.registration_opens_at ? new Date(event.registration_opens_at) : null,
          registrationClosesAt: event.registration_closes_at ? new Date(event.registration_closes_at) : null,
          registrationOverrideUntil: event.registration_override_until
            ? new Date(event.registration_override_until)
            : null,
          firstSessionStart: starts[0] ? new Date(starts[0]) : null,
        },
        now,
      ),
    };
  });
  return items.filter((item) => matchesDates(item, filters));
}

function matchesDates(item: EventListItem, { from, to }: EventListFilters): boolean {
  if (!from && !to) return true;
  if (!item.firstStart || !item.lastEnd) return false; // no dates yet: only shown without a date filter
  const first = item.firstStart.slice(0, 10);
  const last = item.lastEnd.slice(0, 10);
  return (!to || first <= to) && (!from || last >= from);
}

export interface EventDetail {
  event: EventRow & {
    id: string;
    organization_id: string;
    status: EventStatus;
    registration_override_until: string | null;
    cancelled_at: string | null;
  };
  sessions: SessionRow[];
  categories: CategoryRow[];
  documents: DocumentRow[];
  rules: { version: number; body: string } | null;
  /** Database checklist plus the text check done here (placeholders left in the rules). */
  blockers: string[];
  registration: RegistrationState;
}

/** Everything the wizard, the detail page and the preview need, through the caller's rights (RLS). */
export async function loadEvent(supabase: Client, eventId: string): Promise<EventDetail | null> {
  const { data: event, error } = await supabase.from("events").select(EVENT_COLUMNS).eq("id", eventId).maybeSingle();
  if (error) throw new Error(`event_load_failed:${error.code}`);
  if (!event) return null;

  const [sessions, categories, documents, rules, blockers] = await Promise.all([
    supabase.from("event_sessions").select("id, name, starts_at, ends_at").eq("event_id", eventId).order("position"),
    supabase
      .from("categories")
      .select("id, label, age_min, age_max, sex, level, quota, price_fcfa, registration_deadline")
      .eq("event_id", eventId)
      .order("position"),
    supabase.from("required_documents").select("category_id, type, applies_to").eq("event_id", eventId),
    supabase.from("event_rules").select("version, body").eq("event_id", eventId).eq("is_active", true).maybeSingle(),
    supabase.rpc("event_publish_blockers", { p_event_id: eventId }),
  ]);
  for (const result of [sessions, categories, documents, rules, blockers]) {
    if (result.error) throw new Error(`event_load_failed:${result.error.code}`);
  }

  const issues = (blockers.data ?? []).filter(isPublishBlocker) as string[];
  if (rules.data && hasRulesPlaceholders(rules.data.body)) issues.push("rules_placeholders");

  const sessionRows = sessions.data ?? [];
  const starts = sessionRows.map((s) => s.starts_at).sort();
  return {
    event,
    sessions: sessionRows,
    categories: categories.data ?? [],
    documents: documents.data ?? [],
    rules: rules.data ?? null,
    blockers: issues,
    registration: registrationState(
      {
        status: event.status,
        registrationOpensAt: event.registration_opens_at ? new Date(event.registration_opens_at) : null,
        registrationClosesAt: event.registration_closes_at ? new Date(event.registration_closes_at) : null,
        registrationOverrideUntil: event.registration_override_until
          ? new Date(event.registration_override_until)
          : null,
        firstSessionStart: starts[0] ? new Date(starts[0]) : null,
      },
      new Date(),
    ),
  };
}

export interface TeamMember {
  memberId: string;
  role:
    | "event_manager"
    | "finance"
    | "document_verifier"
    | "communication"
    | "door_agent"
    | "platform_admin"
    | "participant";
  firstName: string | null;
  lastName: string | null;
  phoneTail: string;
  expiresAt: string | null;
}

export async function loadTeam(supabase: Client, eventId: string): Promise<TeamMember[]> {
  const { data, error } = await supabase.rpc("event_team", { p_event_id: eventId });
  if (error) throw new Error(`team_load_failed:${error.code}`);
  return (data ?? []).map((row) => ({
    memberId: row.member_id,
    role: row.role,
    firstName: row.first_name,
    lastName: row.last_name,
    phoneTail: row.phone_tail,
    expiresAt: row.expires_at,
  }));
}

/** Latest end of an event's sessions, for the limit of a team grant (display only: the database enforces it). */
export function lastSessionEnd(sessions: SessionRow[]): string | null {
  const ends = sessions.map((s) => s.ends_at).sort();
  return ends[ends.length - 1] ?? null;
}
