"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { log } from "@/lib/log";
import { DatabaseRateLimiter, rateRules } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { requireRole } from "@/server/auth/guards";
import { sec_payments } from "@/messages/sections/payments";
import { sec_errors } from "@/messages/sections/errors";
import type { DeskActionResult, DeskResult } from "./desk-types";

const messages = { payments: sec_payments, errors: sec_errors } as const;

const t = messages.payments.desk;
const DESK_ROLES = ["door_agent", "finance", "event_manager"] as const;
const eventIdSchema = z.uuid();
const lookupSchema = z.object({ eventId: z.uuid(), query: z.string().trim().min(3).max(60) });

type PgError = { code?: string; message?: string };

function sentence(error: PgError): string {
  if (error.code === "42501" || error.message === "forbidden") return t.errors.forbidden;
  if (error.message === "not_authenticated") return t.errors.session;
  log.error("desk_action_failed", { reason: error.code ?? "unknown" });
  return t.errors.generic;
}

/** Roles of the desk for THIS event; the database checks again on every call. */
async function authorize(eventId: string) {
  try {
    return { context: await requireRole(DESK_ROLES, { eventId }) };
  } catch (error) {
    if (!(error instanceof AppError)) throw error;
    return { failure: error.code === "INTERDIT" ? t.errors.forbidden : t.errors.session };
  }
}

/** The agent opens their cash for an event. A cash already open elsewhere is explained, never duplicated. */
export async function openCashSession(eventId: string): Promise<DeskActionResult<{ sessionId: string }>> {
  if (!eventIdSchema.safeParse(eventId).success) return { ok: false, message: t.errors.generic };
  const auth = await authorize(eventId);
  if (!auth.context) return { ok: false, message: auth.failure };
  const { data, error } = await auth.context.supabase.rpc("open_cash_session", { p_event_id: eventId });
  if (error) return { ok: false, message: sentence(error) };
  const row = data?.[0];
  if (!row) return { ok: false, message: t.errors.generic };
  if (!row.ok)
    return { ok: false, message: row.code === "AUTRE_CAISSE_OUVERTE" ? t.session.otherEvent : t.errors.generic };
  revalidatePath(`/staff/evenements/${eventId}/guichet`);
  return { ok: true, data: { sessionId: row.session_id } };
}

/** Looks a file up by desk code or by the start of a name: three characters at least, ten answers at most. */
export async function lookupDesk(input: unknown): Promise<DeskActionResult<DeskResult[]>> {
  const parsed = lookupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: t.search.tooShort };
  const { eventId, query } = parsed.data;
  const auth = await authorize(eventId);
  if (!auth.context) return { ok: false, message: auth.failure };
  const gate = await new DatabaseRateLimiter(createSupabaseAdminClient()).consume(
    rateRules.deskLookupPerAgentMinute,
    auth.context.userId,
  );
  if (!gate.allowed) return { ok: false, message: messages.errors.TROP_DE_REQUETES };
  const { data, error } = await auth.context.supabase.rpc("desk_lookup", { p_event_id: eventId, p_query: query });
  if (error) return { ok: false, message: sentence(error) };
  return {
    ok: true,
    data: (data ?? []).map((row) => ({
      registrationId: row.registration_id,
      deskCode: row.desk_code,
      participantLabel: row.participant_label,
      categoryLabel: row.category_label,
      amountFcfa: row.amount_fcfa,
      status: row.status as DeskResult["status"],
      reservedUntil: row.reserved_until,
    })),
  };
}
