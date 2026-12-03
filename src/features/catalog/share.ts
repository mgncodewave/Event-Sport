import { formatDay } from "@/lib/dates";
import { messages } from "@/messages/fr";
import { firstStart } from "./availability";
import type { PublicEvent } from "./types";

export const eventPath = (slug: string): string => `/evenements/${slug}`;
/** Short link to share (WhatsApp, posters): redirects to the event page. */
export const shortPath = (slug: string): string => `/e/${slug}`;

/**
 * Where "S'inscrire" leads. Registration itself is P05: until then the visitor signs in (or creates an account) and
 * comes back to the event page. P05 replaces this one function with the registration route of the event.
 */
export const registrationPath = (slug: string): string => `/connexion?suite=${encodeURIComponent(eventPath(slug))}`;

/** Slug as the database stores it (`^[a-z0-9]+(-[a-z0-9]+)*$`, 3 to 80 characters). Anything else is never looked up. */
export function isSlug(value: string): boolean {
  return value.length >= 3 && value.length <= 80 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
}

/** Only https links are rendered as links (the database checks it too): never a `javascript:` URL from data. */
export function safeHttpsUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Absolute URL from a path and the public base URL of the site. */
export function absoluteUrl(path: string, base: string): string {
  return new URL(path, base).toString();
}

/** "samedi 5 décembre" for the first day of an event, or "" while no session is entered. */
export function firstDayLabel(event: PublicEvent): string {
  const start = firstStart(event);
  return start ? formatDay(start) : "";
}

/** Text pre-filled in WhatsApp: name, first day, short link. */
export function shareText(event: PublicEvent, shortUrl: string): string {
  return messages.event.share.text(event.name, firstDayLabel(event), shortUrl);
}

/** `wa.me` without a number: WhatsApp opens its contact picker. The text is URL-encoded. */
export function whatsappShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

const DESCRIPTION_LIMIT = 155;

/** One-line description for search engines and link previews: the description when there is one, else the facts. */
export function metaDescription(event: PublicEvent): string {
  const text = event.description.replace(/\s+/g, " ").trim();
  if (!text) return messages.event.metaFallback(event.sport, firstDayLabel(event), event.venue.trim());
  if (text.length <= DESCRIPTION_LIMIT) return text;
  const cut = text.slice(0, DESCRIPTION_LIMIT - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 80 ? cut.slice(0, lastSpace) : cut).replace(/[\s,;:.]+$/, "")}…`;
}
