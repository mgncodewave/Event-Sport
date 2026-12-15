"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { requireUser } from "@/server/auth/guards";
import { CATALOG_TAG } from "@/server/catalog/tags";
import { sec_registration } from "@/messages/sections/registration";
import { sec_errors } from "@/messages/sections/errors";
import { splitChoice, startSchema, submitSchema, type SubmitInput } from "./schemas";

const messages = { registration: sec_registration, errors: sec_errors } as const;

const t = messages.registration;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PgError = { code?: string; message?: string; details?: string | null };

/** Database error -> a message the participant can act on. Codes are logged, never values. */
function messageFor(error: PgError): string {
  switch (error.message) {
    case "registration_closed":
      return t.errors.closed;
    case "category_not_eligible":
      return t.errors.notEligible;
    case "guardian_required":
      return t.errors.guardianRequired;
    case "adult_registers_self":
      return t.errors.adultSelf;
    case "rate_limited":
      return t.errors.rateLimited;
    case "not_a_draft":
      return t.errors.notDraft;
    case "health_info_too_long":
      return t.errors.healthTooLong;
    case "not_found":
      return t.errors.notFound;
    default:
      log.error("registration_action_failed", { reason: error.code ?? "unknown" });
      return t.errors.generic;
  }
}

// ---- Start: choose who takes part and in which category ---------------------------------------------------------

export interface StartState {
  status: "idle" | "error";
  message?: string;
}

/**
 * "Continuer" on the start screen. Creates the draft (or finds the one that is already there) and opens it.
 * The category, the price and the age are recomputed by the database from the identifiers only (SEC-05, T07).
 */
export async function startRegistration(_previous: StartState, formData: FormData): Promise<StartState> {
  let context;
  try {
    context = await requireUser();
  } catch (error) {
    if (error instanceof AppError) redirect("/connexion?raison=session");
    throw error;
  }
  const choice = splitChoice(String(formData.get("choice") ?? ""));
  const parsed = startSchema.safeParse({ eventId: formData.get("eventId"), ...choice });
  if (!choice || !parsed.success) return { status: "error", message: t.start.pickOne };

  const { data, error } = await context.supabase.rpc("create_registration", {
    p_event_id: parsed.data.eventId,
    p_participant_id: parsed.data.participantId,
    p_category_id: parsed.data.categoryId,
  });
  if (error) {
    // The participant already has a file (RG-03): open it instead of failing.
    if (error.message === "already_registered" && UUID.test(error.details ?? "")) {
      redirect(`/inscriptions/${error.details}`);
    }
    if (error.message === "not_found") log.warn("registration_access_denied", { reason: "start" });
    return { status: "error", message: messageFor(error) };
  }
  // A file that was already there keeps its category unless the person picked another one: the move is the
  // database's to allow (draft or expired file, category open to this person) and it recomputes the price itself.
  const moved = await context.supabase.rpc("change_registration_category", {
    p_registration_id: data,
    p_category_id: parsed.data.categoryId,
  });
  // A file that holds a seat is opened as it is.
  if (moved.error && moved.error.message !== "not_a_draft")
    return { status: "error", message: messageFor(moved.error) };
  revalidatePath("/inscriptions");
  redirect(`/inscriptions/${data}`);
}

// ---- Fill in and reserve ----------------------------------------------------------------------------------------

export type SubmitResult =
  | { ok: true; saved: boolean; reservedUntil: string | null }
  | { ok: false; code: string; message: string; full?: boolean };

/**
 * One call for the whole form: saves the acceptances, then (unless the person only saves) takes the hold.
 * Idempotent from end to end: if the answer is lost and the browser asks again, the second call finds the hold the
 * first one took and returns it (SEC-06). The client may therefore resend freely.
 */
export async function submitRegistration(input: SubmitInput): Promise<SubmitResult> {
  let context;
  try {
    context = await requireUser();
  } catch (error) {
    if (error instanceof AppError)
      return { ok: false, code: "NON_AUTHENTIFIE", message: messages.errors.NON_AUTHENTIFIE };
    throw error;
  }
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success) return { ok: false, code: "VALIDATION", message: t.errors.validation };
  const v = parsed.data;

  const saved = await context.supabase.rpc("save_registration_draft", {
    p_registration_id: v.registrationId,
    p_category_id: v.categoryId,
    p_accept_rules: v.acceptRules,
    p_consent_participation: v.consentParticipation,
    p_consent_image: v.consentImage,
    p_consent_health: v.consentHealth,
    p_health_info: v.healthInfo.trim() === "" ? null : v.healthInfo,
  });
  if (saved.error) {
    // A repeated request: the first one already took the hold, so the file is no longer a draft. Not an error.
    const alreadyReserved = saved.error.message === "not_a_draft" && v.intent !== "save";
    if (!alreadyReserved) {
      if (saved.error.message === "not_found") log.warn("registration_access_denied", { reason: "save" });
      return { ok: false, code: "SAVE", message: messageFor(saved.error) };
    }
  }
  if (v.intent === "save") {
    revalidatePath(`/inscriptions/${v.registrationId}`);
    return { ok: true, saved: true, reservedUntil: null };
  }

  const { data, error } = await context.supabase.rpc("reserve_place", {
    p_registration_id: v.registrationId,
    p_cash: v.intent === "cash",
  });
  if (error) {
    if (error.message === "not_found") log.warn("registration_access_denied", { reason: "reserve" });
    return { ok: false, code: "RESERVE", message: messageFor(error) };
  }
  const row = data?.[0];
  if (!row) return { ok: false, code: "RESERVE", message: t.errors.generic };

  // Seats left changed (or a refusal was recorded): the public pages and the participant's pages must follow.
  updateTag(CATALOG_TAG);
  revalidatePath(`/inscriptions/${v.registrationId}`);
  revalidatePath("/inscriptions");

  if (!row.ok) {
    const known = row.code in t.codes ? t.codes[row.code as keyof typeof t.codes] : t.errors.generic;
    return { ok: false, code: row.code, message: known, full: row.code === "PLACE_INDISPONIBLE" };
  }
  return { ok: true, saved: true, reservedUntil: row.reserved_until };
}

/** "Abandonner cette inscription": drops a draft or an expired file (nothing is lost for the organiser: it is in the history). */
export async function abandonRegistration(formData: FormData): Promise<void> {
  const context = await requireUser().catch((error: unknown) => {
    if (error instanceof AppError) redirect("/connexion?raison=session");
    throw error;
  });
  const id = String(formData.get("registrationId") ?? "");
  if (!UUID.test(id)) redirect("/inscriptions");
  const { error } = await context.supabase.rpc("abandon_registration", { p_registration_id: id });
  if (error && error.message === "not_found") log.warn("registration_access_denied", { reason: "abandon" });
  revalidatePath("/inscriptions");
  redirect("/inscriptions");
}
