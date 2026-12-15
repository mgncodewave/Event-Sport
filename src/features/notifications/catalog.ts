import { formatDay, formatTime, librevilleDay } from "@/lib/dates";
import { sec_notifications } from "@/messages/sections/notifications";

const messages = { notifications: sec_notifications } as const;

const t = messages.notifications;

/** A row of public.notifications as the account reads it (RLS: its own rows only). */
export interface NotificationRow {
  id: number;
  kind: string;
  payload: unknown;
  created_at: string;
  read_at: string | null;
}

export interface NotificationView {
  id: number;
  title: string;
  body: string | null;
  href: string;
  unread: boolean;
  time: string;
  day: string;
}

const text = (value: unknown, max = 160): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
const uuid = (value: unknown): string | null =>
  typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value) ? value : null;

/** Screen a notification opens. Only identifiers checked as UUIDs reach a URL. */
export function notificationHref(kind: string, payload: Record<string, unknown>): string {
  const registration = uuid(payload.registration_id);
  const event = uuid(payload.event_id);
  if (kind === "organizer.payment_declared" && event) return `/staff/paiements/a-verifier?evenement=${event}`;
  if (kind.startsWith("organizer.") && event) {
    const documents = kind === "organizer.documents_pending" || kind === "organizer.registration_stale";
    return `/staff/evenements/${event}${documents ? "/documents" : ""}`;
  }
  if (kind.startsWith("admin.")) return "/staff/administration";
  if (kind === "security.email_verification_required") return "/staff/verifier-email";
  if (kind === "organizer.application_approved") return "/staff";
  if (registration) return `/inscriptions/${registration}`;
  if (kind.startsWith("security.") || kind.startsWith("mfa.") || kind.startsWith("account.")) return "/profil";
  if (event) return `/staff/evenements/${event}`;
  return "/notifications";
}

/**
 * Title, body and link of a notification, from its kind and the identifiers it carries. Texts are plain strings: React
 * escapes them where they are shown, so a hostile event name stays text (XSS test in __tests__).
 */
export function describeNotification(row: NotificationRow, now: Date = new Date()): NotificationView {
  const payload = (row.payload && typeof row.payload === "object" ? row.payload : {}) as Record<string, unknown>;
  const at = new Date(row.created_at);
  const reason = text(payload.reason) ?? text(payload.note);
  const parts = [text(payload.event), reason ? t.reason(reason) : null].filter(Boolean);
  return {
    id: row.id,
    title: t.kinds[row.kind] ?? t.fallbackTitle,
    body: parts.length ? parts.join(" · ") : null,
    href: notificationHref(row.kind, payload),
    unread: row.read_at === null,
    time: formatTime(at),
    day: dayLabel(at, now),
  };
}

function dayLabel(at: Date, now: Date): string {
  const day = librevilleDay(at);
  if (day === librevilleDay(now)) return t.today;
  if (day === librevilleDay(new Date(now.getTime() - 86_400_000))) return t.yesterday;
  return formatDay(at, now);
}

/** Consecutive notifications of the same Libreville day, newest day first (the rows come newest first). */
export function groupByDay(
  rows: NotificationRow[],
  now: Date = new Date(),
): { day: string; items: NotificationView[] }[] {
  const groups: { key: string; day: string; items: NotificationView[] }[] = [];
  for (const row of rows) {
    const key = librevilleDay(new Date(row.created_at));
    const view = describeNotification(row, now);
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(view);
    else groups.push({ key, day: view.day, items: [view] });
  }
  return groups.map(({ day, items }) => ({ day, items }));
}
