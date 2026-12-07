import "server-only";
import { log } from "@/lib/log";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * E-mail sending behind an interface (D-002): no sending service is chosen yet. Real adapters (SMTP, API) are added
 * later without touching callers.
 */
export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<{ id: string }>;
}

/** "ri•••@exemple.test": enough to follow a delivery in the logs, never the full address. */
export function maskEmail(address: string): string {
  const [local = "", domain = ""] = address.split("@");
  return `${local.slice(0, 2)}•••@${domain}`;
}

/** Development provider: records that a message left, never its content (no login code in logs). */
export class ConsoleEmailProvider implements EmailProvider {
  readonly name = "console";
  async send(message: EmailMessage) {
    const id = crypto.randomUUID();
    log.info("email_sent", { provider: this.name, id, to_masked: maskEmail(message.to), subject: message.subject });
    return { id };
  }
}

export interface MockEmail extends EmailMessage {
  id: string;
  at: string;
}

const INBOX_LIMIT = 200;
const globalInbox = globalThis as typeof globalThis & { __eventSportEmailInbox?: MockEmail[] };

/**
 * Test and local provider: keeps messages in memory (single server process) so tests and the local inbox page can
 * read them. Refused in production by env validation.
 */
export class MockEmailProvider implements EmailProvider {
  readonly name = "mock";
  constructor(private readonly inbox: MockEmail[] = (globalInbox.__eventSportEmailInbox ??= [])) {}

  async send(message: EmailMessage) {
    const stored = { ...message, id: crypto.randomUUID(), at: new Date().toISOString() };
    this.inbox.unshift(stored);
    this.inbox.length = Math.min(this.inbox.length, INBOX_LIMIT);
    return { id: stored.id };
  }

  messagesFor(to: string): MockEmail[] {
    const address = to.trim().toLowerCase();
    return this.inbox.filter((message) => message.to.toLowerCase() === address);
  }

  clear() {
    this.inbox.length = 0;
  }
}
