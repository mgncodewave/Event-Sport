import { describe, expect, it, vi } from "vitest";

const state = { env: { APP_ENV: "test" } };
vi.mock("@/lib/env", () => ({ serverEnv: () => state.env }));

import { phoneLoginEnabled, requirePhoneLogin } from "../phone-login";

describe("SMS sign-in and number change (D-112)", () => {
  it.each(["local", "test"])("stay on in %s", (env) => {
    state.env = { APP_ENV: env };
    expect(phoneLoginEnabled()).toBe(true);
    expect(() => requirePhoneLogin()).not.toThrow();
  });

  it.each(["staging", "production"])("are refused on the hosted platform (%s)", (env) => {
    state.env = { APP_ENV: env };
    expect(phoneLoginEnabled()).toBe(false);
    expect(() => requirePhoneLogin()).toThrow();
  });
});
