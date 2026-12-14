import "server-only";
import { log } from "@/lib/log";
import type { EmailMessage, EmailProvider } from "./provider";

export interface BrevoConfig {
  apiKey: string;
  fromAddress: string;
  fromName: string;
  /** Injected in tests: no test ever reaches the network. */
  fetchImpl?: typeof fetch;
  endpoint?: string;
}

/**
 * Brevo transactional e-mail (POST /v3/smtp/email). Behind EmailProvider like every provider (D-002). Never logs the
 * address, the subject or the body; a failure reports the HTTP status only.
 */
export class BrevoEmailProvider implements EmailProvider {
  readonly name = "brevo";
  constructor(private readonly config: BrevoConfig) {}

  async send(message: EmailMessage): Promise<{ id: string }> {
    const doFetch = this.config.fetchImpl ?? fetch;
    const response = await doFetch(this.config.endpoint ?? "https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": this.config.apiKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { name: this.config.fromName, email: this.config.fromAddress },
        to: [{ email: message.to }],
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      log.warn("email_provider_error", { provider: this.name, status: response.status });
      throw new Error(`brevo_${response.status}`);
    }
    const data = (await response.json().catch(() => ({}))) as { messageId?: string };
    return { id: data.messageId ?? crypto.randomUUID() };
  }
}
