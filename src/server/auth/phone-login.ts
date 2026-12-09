import { AppError } from "@/lib/errors";
import { serverEnv } from "@/lib/env";

/**
 * Sign-in and sign-up by SMS code are switched off on the hosted platform (staging and production): the e-mail code is
 * the only way in for now (decision of Richard, D-112). Local and test runs keep the SMS path so its tests still run.
 */
export function phoneLoginEnabled(): boolean {
  const env = serverEnv().APP_ENV;
  return env === "local" || env === "test";
}

export function requirePhoneLogin(): void {
  if (!phoneLoginEnabled()) throw new AppError("VALIDATION", { fields: { phone: "indisponible" } });
}
