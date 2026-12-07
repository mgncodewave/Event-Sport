import "server-only";
import { serverEnv } from "@/lib/env";
import { ConsoleEmailProvider, MockEmailProvider, type EmailProvider } from "./provider";

let provider: EmailProvider | undefined;

/** Provider chosen by EMAIL_PROVIDER only (never hard-coded). */
export function emailProvider(): EmailProvider {
  if (provider) return provider;
  provider = serverEnv().EMAIL_PROVIDER === "mock" ? new MockEmailProvider() : new ConsoleEmailProvider();
  return provider;
}

export { ConsoleEmailProvider, MockEmailProvider, maskEmail, type EmailProvider } from "./provider";
export { loginCodeEmail, whatsappLink } from "./templates";
