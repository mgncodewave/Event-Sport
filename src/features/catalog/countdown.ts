import { sec_event } from "@/messages/sections/event";

const messages = { event: sec_event } as const;

const t = messages.event.countdown;

/**
 * "Plus que 3 jours pour t'inscrire". Whole days from 48 hours before the deadline, then hours and minutes, so the
 * last day is precise. Null when the deadline is missing, already behind us, or more than two weeks away (the page then
 * shows the closing date: a countdown of months reads like a false urgency, M02-05).
 */
export function countdownLabel(deadline: Date | null, now: Date): string | null {
  if (!deadline) return null;
  const ms = deadline.getTime() - now.getTime();
  if (ms <= 0) return null;
  const minutes = Math.ceil(ms / 60_000);
  const days = Math.floor(minutes / (24 * 60));
  if (days > 14) return null;
  if (days >= 2) return t.days(days);
  if (minutes >= 60) return t.hours(Math.floor(minutes / 60), minutes % 60);
  return t.minutes(Math.max(minutes, 1));
}
