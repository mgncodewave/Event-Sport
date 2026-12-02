import "server-only";
import type { E164 } from "@/lib/phone";
import { maskPhone } from "@/lib/phone";
import { log } from "@/lib/log";

/**
 * SMS sending behind an interface (D-002): no operator is chosen yet. Real adapters are added once a
 * provider is selected (P10), without touching callers.
 */
export interface SmsProvider {
  readonly name: string;
  send(to: E164, body: string): Promise<{ id: string }>;
}

/**
 * Development provider: records that a message left, never its content (CLAUDE.md: no login code in logs).
 * To read codes in development, use the `mock` provider and its inbox page.
 */
export class ConsoleSmsProvider implements SmsProvider {
  readonly name = "console";
  async send(to: E164, body: string) {
    const id = crypto.randomUUID();
    log.info("sms_sent", { provider: this.name, id, to_masked: maskPhone(to), length: body.length });
    return { id };
  }
}

export interface MockSms {
  id: string;
  to: E164;
  body: string;
  at: string;
}

const INBOX_LIMIT = 200;
const globalInbox = globalThis as typeof globalThis & { __eventSportSmsInbox?: MockSms[] };

/**
 * Test and local provider: keeps messages in memory (single server process) so tests and the local
 * inbox page can read them. Refused in production by env validation.
 */
export class MockSmsProvider implements SmsProvider {
  readonly name = "mock";
  constructor(private readonly inbox: MockSms[] = (globalInbox.__eventSportSmsInbox ??= [])) {}

  async send(to: E164, body: string) {
    const message = { id: crypto.randomUUID(), to, body, at: new Date().toISOString() };
    this.inbox.unshift(message);
    this.inbox.length = Math.min(this.inbox.length, INBOX_LIMIT);
    return { id: message.id };
  }

  messagesFor(to: E164): MockSms[] {
    return this.inbox.filter((message) => message.to === to);
  }

  clear() {
    this.inbox.length = 0;
  }
}
