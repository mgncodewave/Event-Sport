import "server-only";
import { z } from "zod";
import { log } from "@/lib/log";
import { notificationSender } from "@/config/notifications";
import { isAllowedCountry, isE164, type E164 } from "@/lib/phone";
import type { RateLimiter } from "@/lib/rate-limit";
import {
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
    reason: v.reason ?? null,
    docType: v.doc_type ?? null,
    missing: v.missing ?? null,
  };
}

/** Messages written by notify() (in-app catalogue): the text is already in the row, only the e-mail envelope is added here. */
const genericSchema = z.object({
  generic: z.object({
    title: z.string().min(1).max(120),
    lines: z.array(z.string().max(500)).min(1).max(10),
    href: z.string().nullable().optional(),
  }),
});

export function renderGenericEmail(
  generic: z.infer<typeof genericSchema>["generic"],
  baseUrl: string,
): { subject: string; text: string; html: string } {
  const base = baseUrl.replace(/\/$/, "");
  const link = generic.href && /^\/[^/]/.test(generic.href) ? `${base}${generic.href}` : null;
  const signature = `${notificationSender.name}.`;
  const paragraphs = [
    ...generic.lines,
    ...(link ? [`Ouvrir : ${link}`] : []),
    `Nous ne vous demanderons jamais votre code PIN Mobile Money ni le code de connexion reçu par SMS.`,
    signature,
  ];
  const esc = (t: string) =>
    t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const html = `<!doctype html><html lang="fr"><body style="margin:0;padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#0b1714;background:#f7f8f4"><h1 style="margin:0 0 16px;font-size:22px">${esc(generic.title)}</h1>${paragraphs
    .map(
      (p) =>
        `<p style="margin:0 0 14px">${esc(p).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#14532d">$1</a>')}</p>`,
    )
    .join("")}</body></html>`;
  return { subject: generic.title, text: paragraphs.join("\n\n"), html };
}

const isKind = (kind: string): kind is NotificationKind => (notificationKinds as readonly string[]).includes(kind);

/**
 * One pass of the sender (called by the cron route): queue the reminders that are due, claim the due rows, send each one
 * through the provider chosen by configuration, record the result. Never logs a number, an address or a text.
 */
export async function runNotifications(deps: WorkerDeps): Promise<WorkerSummary> {
  const summary: WorkerSummary = { reminders: 0, claimed: 0, sent: 0, retried: 0, failed: 0, skipped: 0, deferred: 0 };
  summary.reminders = await deps.db.queueReminders(deps.now());
  const rows = await deps.db.claim(deps.batchSize ?? 50);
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
    const generic = genericSchema.safeParse(row.vars);
    if (generic.success) {
      if (row.channel !== "email" || !row.email) {
        await close(row, "skipped", row.channel !== "email" ? "unsupported_channel" : "no_email");
        continue;
      }
      try {
        await deps.email.send({ to: row.email, ...renderGenericEmail(generic.data.generic, deps.baseUrl) });
      } catch (error) {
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
      continue;
    }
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
