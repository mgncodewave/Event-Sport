import "server-only";
import { z } from "zod";
import { log } from "@/lib/log";
import { isAllowedCountry, isE164, type E164 } from "@/lib/phone";
import type { RateLimiter } from "@/lib/rate-limit";
import {
  emailKinds,
  notificationKinds,
  renderNotification,
  type NotificationKind,
  type NotificationVars,
} from "@/messages/notifications";
import type { EmailProvider } from "@/server/email";
import type { SmsProvider } from "@/server/sms";

/** A due message as the database hands it over: variables captured when it was queued, the address read just now. */
export interface ClaimedRow {
  id: string;
  kind: string;
  channel: "sms" | "email";
  audience: "self" | "guardian";
  registration_id: string | null;
  event_id: string | null;
  vars: unknown;
  attempts: number;
  phone: string | null;
  email: string | null;
}

export type MarkResult = "sent" | "retry" | "skipped" | "deferred";

/** What the worker needs from the database (service role). Faked in unit tests. */
export interface OutboxDb {
  queueReminders(at: Date): Promise<number>;
  claim(limit: number): Promise<ClaimedRow[]>;
  mark(id: string, result: MarkResult, error?: string): Promise<string>;
  housekeeping(): Promise<number>;
}

export interface WorkerDeps {
  db: OutboxDb;
  sms: SmsProvider;
  email: EmailProvider;
  limiter: RateLimiter;
  dailySmsBudget: number;
  allowedCountryCodes: readonly string[];
  baseUrl: string;
  now(): Date;
  /** Raised when the daily SMS budget passes half and when it runs out (doc 09 §6.1). */
  alert(event: "sms_budget_half" | "sms_budget_exhausted"): Promise<void>;
  batchSize?: number;
}

export interface WorkerSummary {
  reminders: number;
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
  skipped: number;
  deferred: number;
}

const varsSchema = z.object({
  event: z.string().default(""),
  venue: z.string().default(""),
  starts_at: z.string().nullable().optional(),
  person: z.string().default(""),
  amount: z.number().int().default(0),
  until: z.string().nullable().optional(),
  cash: z.boolean().default(false),
  reason: z.string().nullable().optional(),
  doc_type: z.string().nullable().optional(),
  missing: z.enum(["payment", "documents"]).nullable().optional(),
  count: z.number().int().positive().optional(),
  category: z.string().max(200).nullable().optional(),
  percent: z.number().int().min(0).max(100).nullable().optional(),
  organization: z.string().max(120).nullable().optional(),
  note: z.string().max(500).nullable().optional(),
});

function toVars(raw: unknown): NotificationVars | null {
  const parsed = varsSchema.safeParse(raw);
  if (!parsed.success) return null;
  const v = parsed.data;
  const date = (value: string | null | undefined) => {
    if (!value) return null;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  };
  return {
    event: v.event,
    venue: v.venue,
    startsAt: date(v.starts_at),
    person: v.person,
    amount: v.amount,
    until: date(v.until),
    cash: v.cash,
    reason: v.reason ?? v.note ?? null,
    docType: v.doc_type ?? null,
    missing: v.missing ?? null,
    count: v.count,
    category: v.category ?? null,
    percent: v.percent ?? null,
    organization: v.organization ?? null,
  };
}

const knownKinds: readonly string[] = [...notificationKinds, ...emailKinds];
const isKind = (kind: string): kind is NotificationKind => knownKinds.includes(kind);

/**
 * One pass of the sender (called by the cron route): queue the reminders that are due, claim the due rows, send each one
 * through the provider chosen by configuration, record the result. Never logs a number, an address or a text.
 */
export async function runNotifications(deps: WorkerDeps): Promise<WorkerSummary> {
  const summary: WorkerSummary = { reminders: 0, claimed: 0, sent: 0, retried: 0, failed: 0, skipped: 0, deferred: 0 };
  summary.reminders = await deps.db.queueReminders(deps.now());
  const rows = await deps.db.claim(deps.batchSize ?? 20);
  summary.claimed = rows.length;
  let budgetOut = false;

  const close = async (row: ClaimedRow, result: MarkResult, error?: string) => {
    const outcome = await deps.db.mark(row.id, result, error);
    if (outcome === "sent") summary.sent += 1;
    else if (outcome === "retry") summary.retried += 1;
    else if (outcome === "failed") summary.failed += 1;
    else if (outcome === "skipped") summary.skipped += 1;
    else if (outcome === "deferred") summary.deferred += 1;
  };

  for (const row of rows) {
    if (!isKind(row.kind)) {
      await close(row, "skipped", "unknown_kind");
      continue;
    }
    const vars = toVars(row.vars);
    if (!vars) {
      await close(row, "skipped", "bad_variables");
      continue;
    }
    const message = renderNotification({
      kind: row.kind,
      audience: row.audience,
      vars,
      baseUrl: deps.baseUrl,
      now: deps.now(),
      registrationId: row.registration_id,
      eventId: row.event_id,
    });

    try {
      if (row.channel === "sms") {
        const phone = row.phone && row.phone.startsWith("+") ? row.phone : row.phone ? `+${row.phone}` : "";
        if (!isE164(phone)) {
          await close(row, "skipped", "no_phone");
          continue;
        }
        if (!isAllowedCountry(phone as E164, deps.allowedCountryCodes)) {
          await close(row, "skipped", "country_not_allowed");
          continue;
        }
        if (budgetOut) {
          await close(row, "deferred", "sms_budget");
          continue;
        }
        const budget = await deps.limiter.consume(
          { name: "sms_daily_budget", limit: deps.dailySmsBudget, windowSeconds: 24 * 3600 },
          "all",
        );
        if (budget.allowed && budget.remaining === Math.floor(deps.dailySmsBudget / 2))
          await deps.alert("sms_budget_half");
        if (!budget.allowed) {
          budgetOut = true;
          if (budget.remaining === 0) await deps.alert("sms_budget_exhausted");
          await close(row, "deferred", "sms_budget");
          continue;
        }
        await deps.sms.send(phone as E164, message.sms);
      } else {
        if (!row.email) {
          await close(row, "skipped", "no_email");
          continue;
        }
        await deps.email.send({
          to: row.email,
          subject: message.email.subject,
          text: message.email.text,
          html: message.email.html,
        });
      }
    } catch (error) {
      // The provider's message may quote the number or the text: only the kind of failure is kept.
      log.warn("notification_send_failed", {
        id: row.id,
        kind: row.kind,
        channel: row.channel,
        attempts: row.attempts,
        error: error instanceof Error ? error.name : "unknown",
      });
      await close(row, "retry", "send_failed");
      continue;
    }
    await close(row, "sent");
  }

  await deps.db.housekeeping();
  log.info("notifications_run", { ...summary });
  return summary;
}
