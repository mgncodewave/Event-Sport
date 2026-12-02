import "server-only";
import { serverEnv } from "@/lib/env";
import { ConsoleSmsProvider, MockSmsProvider, type SmsProvider } from "./provider";

let provider: SmsProvider | undefined;

/** Provider chosen by SMS_PROVIDER only (never hard-coded). */
export function smsProvider(): SmsProvider {
  if (provider) return provider;
  const name = serverEnv().SMS_PROVIDER;
  provider = name === "mock" ? new MockSmsProvider() : new ConsoleSmsProvider();
  return provider;
}

export { MockSmsProvider, ConsoleSmsProvider, type SmsProvider } from "./provider";
export { loginCodeSms } from "./templates";
