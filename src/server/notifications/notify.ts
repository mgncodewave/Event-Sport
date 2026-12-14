import "server-only";
import { notificationCatalog, type CatalogKind, type CatalogVars } from "@/messages/notification-catalog";

/** What notify() needs from the database: one service-role RPC. Faked in unit tests. */
export interface NotifyDb {
  notifyProfile(args: {
    profileId: string;
    kind: string;
    dedupeKey: string;
    category: string;
    title: string;
    body: string;
    href: string;
    eventId: string | null;
    emailLines: string[];
  }): Promise<number | null>;
}

export interface NotifyInput {
  profileId: string;
  kind: CatalogKind;
  /** The fact this is about (a payment id, a document id...): the same fact never notifies twice. */
  dedupeKey: string;
  vars?: CatalogVars;
  eventId?: string | null;
  /** Overrides the catalogue destination (an exact registration, for instance). Must be a path of this site. */
  href?: string;
}

/**
 * The single entry point for in-app and e-mail notifications. Picks the text from the catalogue, applies the person's
 * preferences and anti-spam rules in the database, and queues the e-mail in the outbox (sent by the worker through the
 * provider chosen by configuration). Returns the notification id, or null when it was a replay or switched off.
 * A failure never breaks the business action that caused it: the caller gets false and the error is not thrown.
 */
export async function notify(db: NotifyDb, input: NotifyInput): Promise<{ ok: boolean; id: number | null }> {
  const entry = notificationCatalog[input.kind];
  const { title, body } = entry.render(input.vars ?? {});
  const href = input.href && /^\/[^/]/.test(input.href) ? input.href : entry.href;
  try {
    const id = await db.notifyProfile({
      profileId: input.profileId,
      kind: input.kind,
      dedupeKey: input.dedupeKey,
      category: entry.category,
      title,
      body,
      href,
      eventId: input.eventId ?? null,
      emailLines: [body],
    });
    return { ok: true, id };
  } catch {
    return { ok: false, id: null };
  }
}
