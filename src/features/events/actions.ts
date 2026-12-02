"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { isWallTime } from "@/lib/dates";
import { log } from "@/lib/log";
import { parseGabonNational } from "@/lib/phone";
import { requireRecentAuthentication, requireRole, type AuthContext } from "@/server/auth/guards";
import { messages } from "@/messages/fr";
import { hasRulesPlaceholders } from "./defaults";
import { categoriesPayload, sessionsPayload, toInstant } from "./payloads";
import {
  categoriesSchema,
  createEventSchema,
  fieldErrors,
  infoSchema,
  reasonSchema,
  rulesSchema,
  type CategoriesInput,
  type InfoInput,
  type RulesInput,
} from "./schemas";
import { slugCandidate, slugify } from "./slug";
import type { ActionFailureCode, ActionResult } from "./types";

const t = messages.events;
const MANAGER_ROLES = ["event_manager", "platform_admin"] as const;
const uuid = z.uuid();

type Failure = Extract<ActionResult, { ok: false }>;
type PgError = { code?: string; message?: string; details?: string | null };

const fail = (code: ActionFailureCode, message: string, extra: Partial<Failure> = {}): Failure => ({
  ok: false,
  code,
  message,
  ...extra,
});
const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data, savedAt: new Date().toISOString() });

/** Authorises the caller for one event. The database re-checks every write through RLS and column grants. */
async function authorize(eventId: string, options: { critical?: boolean } = {}): Promise<AuthContext | Failure> {
  if (!uuid.safeParse(eventId).success) return fail("not_found", t.errors.notFound);
  try {
    const context = await requireRole(MANAGER_ROLES, { eventId });
    if (options.critical) requireRecentAuthentication(context);
    return context;
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    if (error.code === "REAUTHENTIFICATION_REQUISE") return fail("reauth", t.detail.reauth);
    if (error.code === "INTERDIT") return fail("forbidden", t.errors.forbidden);
    return fail("auth", messages.errors[error.code]);
  }
}

const isFailure = (value: AuthContext | Failure): value is Failure => "ok" in value;

/** Postgres/PostgREST error -> a message the organiser can act on. Never logs values, only codes. */
function mapDbError(error: PgError, fallback: Partial<Failure> = {}): Failure {
  const message = error.message ?? "";
  if (error.code === "42501" || message === "forbidden") return fail("forbidden", t.errors.forbidden);
  if (message === "event_cancelled") return fail("cancelled", t.errors.eventCancelled);
  if (message === "invalid_transition") return fail("invalid_transition", t.detail.invalidTransition);
  if (message === "publish_blocked") {
    return fail("blocked", t.detail.checklistBlocked, { blockers: (error.details ?? "").split(",").filter(Boolean) });
  }
  if (error.code === "23505" && /slug/.test(`${message} ${error.details ?? ""}`)) {
    return fail("validation", t.errors.slugTaken, { fields: { slug: t.errors.slugTaken } });
  }
  log.error("event_action_failed", { code: error.code ?? "unknown", reason: message.slice(0, 60) });
  return { ...fail("error", t.errors.generic), ...fallback };
}

function refresh(eventId?: string) {
  revalidatePath("/staff/evenements");
  if (eventId) revalidatePath(`/staff/evenements/${eventId}`, "layout");
}

// ---- Creation ---------------------------------------------------------------------------------------------------

export interface CreateEventState {
  status: "idle" | "error";
  message?: string;
  fields?: Record<string, string>;
}

/** "Nouvel événement": a name and a sport are enough to open a draft; the wizard does the rest. */
export async function createEvent(_previous: CreateEventState, formData: FormData): Promise<CreateEventState> {
  const context = await requireRole(MANAGER_ROLES).catch((error: unknown) => {
    if (error instanceof AppError) redirect("/staff/connexion?raison=acces");
    throw error;
  });
  const parsed = createEventSchema.safeParse({ name: formData.get("name") ?? "", sport: formData.get("sport") ?? "" });
  if (!parsed.success)
    return { status: "error", message: messages.errors.VALIDATION, fields: fieldErrors(parsed.error) };

  // Creating an event is an organisation-wide right (an event-scoped manager cannot create events).
  const grant = context.roles.find((g) => MANAGER_ROLES.includes(g.role as "event_manager") && g.eventId === null);
  if (!grant) return { status: "error", message: t.create.forbidden };

  const base = slugify(parsed.data.name) || "evenement";
  let createdId: string | null = null;
  for (let attempt = 1; attempt <= 6 && !createdId; attempt++) {
    const slug = slugCandidate(base.length >= 3 ? base : `${base}-evenement`, attempt);
    const { data, error } = await context.supabase
      .from("events")
      .insert({ organization_id: grant.organizationId, name: parsed.data.name, slug, sport: parsed.data.sport })
      .select("id")
      .single();
    if (data) createdId = data.id;
    else if (error?.code !== "23505") {
      const failure = mapDbError(error ?? {});
      return { status: "error", message: failure.message };
    }
  }
  if (!createdId) return { status: "error", message: t.create.slugTaken, fields: { name: t.create.slugTaken } };
  refresh();
  redirect(`/staff/evenements/${createdId}/modifier`);
}

// ---- Draft saving (S20, autosave) -------------------------------------------------------------------------------

async function statusOf(context: AuthContext, eventId: string) {
  const { data } = await context.supabase.from("events").select("status").eq("id", eventId).maybeSingle();
  return data?.status ?? null;
}

function pairs(value: unknown): { id: string; label: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) =>
    item && typeof item === "object" && "id" in item && typeof item.id === "string"
      ? [
          {
            id: item.id,
            label: String(
              (item as { name?: unknown; label?: unknown }).name ?? (item as { label?: unknown }).label ?? "",
            ),
          },
        ]
      : [],
  );
}

/** Step 1. Rows come back in the order sent, so the client can attach the new ids to its rows. */
export async function saveInfo(
  eventId: string,
  input: InfoInput,
): Promise<ActionResult<{ sessions: { id: string }[] }>> {
  const context = await authorize(eventId);
  if (isFailure(context)) return context;
  const parsed = infoSchema.safeParse(input);
  if (!parsed.success) return fail("validation", messages.errors.VALIDATION, { fields: fieldErrors(parsed.error) });

  const status = await statusOf(context, eventId);
  if (!status) return fail("not_found", t.errors.notFound);
  if (status === "cancelled") return fail("cancelled", t.errors.eventCancelled);

  const info = parsed.data;
  const { error } = await context.supabase
    .from("events")
    .update({
      name: info.name,
      sport: info.sport,
      description: info.description,
      venue: info.venue,
      venue_map_url: info.venueMapUrl,
      registration_opens_at: toInstant(info.registrationOpensAt),
      registration_closes_at: toInstant(info.registrationClosesAt),
      // The public link is frozen at publication (links are shared and printed).
      ...(status === "draft" ? { slug: info.slug } : {}),
    })
    .eq("id", eventId);
  if (error) return mapDbError(error);

  const sessions = await context.supabase.rpc("replace_event_sessions", {
    p_event_id: eventId,
    p_sessions: sessionsPayload(info.sessions),
  });
  if (sessions.error) return mapDbError(sessions.error);
  refresh(eventId);
  return ok({ sessions: pairs(sessions.data).map(({ id }) => ({ id })) });
}

/** Steps 2 and 3 (categories carry their required documents) with the age rule and the refund policy. */
export async function saveCategories(
  eventId: string,
  input: CategoriesInput,
): Promise<ActionResult<{ categories: { id: string }[] }>> {
  const context = await authorize(eventId);
  if (isFailure(context)) return context;
  const parsed = categoriesSchema.safeParse(input);
  if (!parsed.success) return fail("validation", messages.errors.VALIDATION, { fields: fieldErrors(parsed.error) });

  const status = await statusOf(context, eventId);
  if (!status) return fail("not_found", t.errors.notFound);
  if (status === "cancelled") return fail("cancelled", t.errors.eventCancelled);

  const value = parsed.data;
  const { error } = await context.supabase
    .from("events")
    .update({
      refund_cutoff_days: value.refundCutoffDays,
      refund_before_cutoff: value.refundBeforeCutoff,
      refund_after_cutoff: value.refundAfterCutoff,
      refund_medical_exception: value.refundMedicalException,
      // Age rules move people between categories: frozen once the event is published.
      ...(status === "draft"
        ? { age_reference_mode: value.ageReferenceMode, age_calculation: value.ageCalculation }
        : {}),
    })
    .eq("id", eventId);
  if (error) return mapDbError(error);

  const categories = await context.supabase.rpc("replace_event_categories", {
    p_event_id: eventId,
    p_categories: categoriesPayload(value.categories),
  });
  if (categories.error) return mapDbError(categories.error);
  refresh(eventId);
  return ok({ categories: pairs(categories.data).map(({ id }) => ({ id })) });
}

/** Rules text. A draft keeps one editable version; once published, each change is a new version. */
export async function saveRules(eventId: string, input: RulesInput): Promise<ActionResult<{ version: number }>> {
  const context = await authorize(eventId);
  if (isFailure(context)) return context;
  const parsed = rulesSchema.safeParse(input);
  if (!parsed.success) return fail("validation", messages.errors.VALIDATION, { fields: fieldErrors(parsed.error) });

  const { data, error } = await context.supabase.rpc("save_event_rules", {
    p_event_id: eventId,
    p_body: parsed.data.body,
  });
  if (error) return mapDbError(error);
  refresh(eventId);
  return ok({ version: data });
}

// ---- Life cycle -------------------------------------------------------------------------------------------------

const targetStatus = z.enum(["public", "private", "closed"]);

/** Publish (public or private), close, or re-open. Publication re-runs the checklist in the database. */
export async function changeStatus(eventId: string, to: "public" | "private" | "closed"): Promise<ActionResult> {
  const context = await authorize(eventId);
  if (isFailure(context)) return context;
  const target = targetStatus.safeParse(to);
  if (!target.success) return fail("validation", messages.errors.VALIDATION);

  if (target.data !== "closed") {
    // The database checklist cannot read the text: refuse rules that still hold template placeholders.
    const { data: rules } = await context.supabase
      .from("event_rules")
      .select("body")
      .eq("event_id", eventId)
      .eq("is_active", true)
      .maybeSingle();
    if (rules && hasRulesPlaceholders(rules.body)) {
      return fail("blocked", t.detail.checklistBlocked, { blockers: ["rules_placeholders"] });
    }
  }
  const { error } = await context.supabase.rpc("change_event_status", { p_event_id: eventId, p_to: target.data });
  if (error) return mapDbError(error);
  refresh(eventId);
  return ok(null);
}

const extendSchema = z.object({
  until: z.string().refine(isWallTime, t.errors.dateTime),
  reason: reasonSchema,
});

/** Closing waiver (RG-06): postpones the closing, with a reason kept in the audit log. */
export async function extendRegistration(
  eventId: string,
  input: { until: string; reason: string },
): Promise<ActionResult> {
  const context = await authorize(eventId);
  if (isFailure(context)) return context;
  const parsed = extendSchema.safeParse(input);
  if (!parsed.success) return fail("validation", messages.errors.VALIDATION, { fields: fieldErrors(parsed.error) });

  const { error } = await context.supabase.rpc("extend_registration", {
    p_event_id: eventId,
    p_until: toInstant(parsed.data.until)!,
    p_reason: parsed.data.reason,
  });
  if (error) {
    if (error.message === "invalid_until") {
      return fail("validation", t.detail.extendInvalid, { fields: { until: t.detail.extendInvalid } });
    }
    if (error.message === "reason_required") {
      return fail("validation", t.errors.reasonLength, { fields: { reason: t.errors.reasonLength } });
    }
    return mapDbError(error);
  }
  refresh(eventId);
  return ok(null);
}

/** Cancellation (RG-20): final. Records the intention to refund and to inform; P07 and P10 execute it. */
export async function cancelEvent(eventId: string, reason: string): Promise<ActionResult> {
  const context = await authorize(eventId, { critical: true });
  if (isFailure(context)) return context;
  const parsed = reasonSchema.safeParse(reason);
  if (!parsed.success) return fail("validation", t.errors.reasonLength, { fields: { reason: t.errors.reasonLength } });

  const { error } = await context.supabase.rpc("cancel_event", { p_event_id: eventId, p_reason: parsed.data });
  if (error) return mapDbError(error);
  refresh(eventId);
  return ok(null);
}

/** Copies categories, required documents and the active rules; dates are to be entered. Returns the new id. */
export async function duplicateEvent(eventId: string, name: string): Promise<ActionResult<{ id: string }>> {
  const context = await authorize(eventId);
  if (isFailure(context)) return context;
  const parsed = createEventSchema.shape.name.safeParse(name);
  if (!parsed.success) return fail("validation", t.errors.nameShort, { fields: { name: t.errors.nameShort } });

  const base = slugify(parsed.data);
  for (let attempt = 1; attempt <= 6; attempt++) {
    const slug = slugCandidate(base.length >= 3 ? base : `${base}-evenement`, attempt);
    const { data, error } = await context.supabase.rpc("duplicate_event", {
      p_event_id: eventId,
      p_name: parsed.data,
      p_slug: slug,
    });
    if (data) {
      refresh();
      return ok({ id: data });
    }
    if (error?.code !== "23505") return mapDbError(error ?? {});
  }
  return fail("validation", t.create.slugTaken, { fields: { name: t.create.slugTaken } });
}

// ---- Event team (SEC-07) ----------------------------------------------------------------------------------------

const grantSchema = z.object({
  identifier: z.string().trim().min(1, t.team.errors.identifier),
  role: z.enum(["event_manager", "finance", "document_verifier", "communication", "door_agent"]),
  expires: z.string().refine(isWallTime, t.errors.dateTime),
});

/** Assigns a role limited to this event and to a date. Role changes need a recent authentication. */
export async function grantEventRole(
  eventId: string,
  input: { identifier: string; role: string; expires: string },
): Promise<ActionResult> {
  const context = await authorize(eventId, { critical: true });
  if (isFailure(context)) return context;
  const parsed = grantSchema.safeParse(input);
  if (!parsed.success) return fail("validation", messages.errors.VALIDATION, { fields: fieldErrors(parsed.error) });

  const identifier = parsed.data.identifier.includes("@")
    ? parsed.data.identifier.toLowerCase()
    : parseGabonNational(parsed.data.identifier);
  if (!identifier) {
    return fail("validation", t.team.errors.identifier, { fields: { identifier: t.team.errors.identifier } });
  }
  const { error } = await context.supabase.rpc("grant_event_role", {
    p_event_id: eventId,
    p_identifier: identifier,
    p_role: parsed.data.role,
    p_expires_at: toInstant(parsed.data.expires)!,
  });
  if (error) {
    // One neutral answer whether the account does not exist or is not a staff account (no probing).
    if (error.message === "grantee_unavailable") {
      return fail("validation", t.team.errors.unavailable, { fields: { identifier: t.team.errors.unavailable } });
    }
    if (error.message === "cannot_grant_self") return fail("validation", t.team.errors.self);
    if (error.message === "invalid_expiry") {
      return fail("validation", t.team.errors.expiry, { fields: { expires: t.team.errors.expiry } });
    }
    return mapDbError(error);
  }
  refresh(eventId);
  return ok(null);
}

export async function revokeEventRole(eventId: string, memberId: string): Promise<ActionResult> {
  const context = await authorize(eventId, { critical: true });
  if (isFailure(context)) return context;
  if (!uuid.safeParse(memberId).success) return fail("not_found", t.errors.notFound);
  const { error } = await context.supabase.rpc("revoke_event_role", { p_member_id: memberId });
  if (error) return mapDbError(error);
  refresh(eventId);
  return ok(null);
}
