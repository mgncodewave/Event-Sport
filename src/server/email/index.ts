import "server-only";
import { serverEnv } from "@/lib/env";
import { notificationSender } from "@/config/notifications";
import { BrevoEmailProvider, ConsoleEmailProvider, MockEmailProvider, type EmailProvider } from "./provider";

let provider: EmailProvider | undefined;

/** Provider chosen by EMAIL_PROVIDER only (never hard-coded). */
export function emailProvider(): EmailProvider {
  if (provider) return provider;
  const env = serverEnv();
  if (env.EMAIL_PROVIDER === "brevo" && env.BREVO_API_KEY && env.EMAIL_FROM_ADDRESS) {
    provider = new BrevoEmailProvider(env.BREVO_API_KEY, {
      name: notificationSender.name,
      email: env.EMAIL_FROM_ADDRESS,
    });
  } else {
    provider = env.EMAIL_PROVIDER === "mock" ? new MockEmailProvider() : new ConsoleEmailProvider();
  }
  return provider;
}

export {
  BrevoEmailProvider,
  ConsoleEmailProvider,
  EmailSendError,
  MockEmailProvider,
  maskEmail,
  type EmailProvider,
} from "./provider";
export { loginCodeEmail, whatsappLink } from "./templates";
