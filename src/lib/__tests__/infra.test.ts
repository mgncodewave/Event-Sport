import { describe, expect, it } from "vitest";
import { z } from "zod";
import { EnvError, parsePublicEnv, parseServerEnv } from "@/lib/env";
import { AppError, toAppError } from "@/lib/errors";
import { redact } from "@/lib/log";
import { DatabaseRateLimiter, MemoryRateLimiter, hashKey, type RpcClient } from "@/lib/rate-limit";
import { route } from "@/lib/api/handler";

const validServer = {
  APP_ENV: "local",
  SUPABASE_SERVICE_ROLE_KEY: "x".repeat(40),
  PAYMENT_PROVIDER: "mock",
  SMS_PROVIDER: "console",
  EMAIL_PROVIDER: "mock",
  CRON_SECRET: "c".repeat(32),
  RATE_LIMIT_PEPPER: "p".repeat(32),
  SEND_SMS_HOOK_SECRET: "v1,whsec_ZmFrZS1zZWNyZXQtZm9yLWxvY2FsLWRldi1vbmx5",
  SESSION_ACTIVITY_SECRET: "a".repeat(32),
};

describe("env", () => {
  it("accepts a valid server env with defaults", () => {
    const env = parseServerEnv(validServer);
    expect(env.SMS_ALLOWED_COUNTRY_CODES).toBe("241");
    expect(env.SMS_DAILY_BUDGET).toBe(500);
  });

  it("fails explicitly and names the missing variable without its value", () => {
    const { CRON_SECRET: _omit, ...rest } = validServer;
    try {
      parseServerEnv(rest);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvError);
      expect((error as EnvError).message).toContain("CRON_SECRET");
    }
  });

  it("refuses a real-looking payment provider (only mock exists, D-002)", () => {
    expect(() => parseServerEnv({ ...validServer, PAYMENT_PROVIDER: "pawapay" })).toThrow(EnvError);
  });

  it("needs a key and a sending address to send through Brevo (D-115)", () => {
    expect(() => parseServerEnv({ ...validServer, EMAIL_PROVIDER: "brevo" })).toThrow(/BREVO_API_KEY/);
    const env = parseServerEnv({
      ...validServer,
      EMAIL_PROVIDER: "brevo",
      BREVO_API_KEY: "xkeysib-fake-key-for-tests-0000",
      EMAIL_FROM_ADDRESS: "notifications@exemple.test",
    });
    expect(env.EMAIL_PROVIDER).toBe("brevo");
  });

  it("forbids console providers in production", () => {
    expect(() => parseServerEnv({ ...validServer, APP_ENV: "production" })).toThrow(/production/);
  });

  it("does not leak secret values in error messages", () => {
    try {
      parseServerEnv({ ...validServer, CRON_SECRET: "short-secret-value" });
    } catch (error) {
      expect((error as Error).message).not.toContain("short-secret-value");
    }
  });

  it("validates public env", () => {
    expect(() =>
      parsePublicEnv({
        NEXT_PUBLIC_APP_URL: "nope",
        NEXT_PUBLIC_SUPABASE_URL: "http://x",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "k",
      }),
    ).toThrow(EnvError);
  });
});

describe("errors", () => {
  it("serializes to { code, message, action }", () => {
    expect(new AppError("PLACE_INDISPONIBLE").toBody()).toEqual({
      code: "PLACE_INDISPONIBLE",
      message: "Cette catégorie est complète.",
      action: "liste_attente",
    });
  });
  it("hides unknown errors behind ERREUR_INTERNE", () => {
    const e = toAppError(new Error("db password is hunter2"));
    expect(e.code).toBe("ERREUR_INTERNE");
    expect(e.message).not.toContain("hunter2");
  });
});

describe("route handler", () => {
  const handler = route({ name: "test", body: z.object({ quantity: z.number().int() }) }, async ({ body }) => ({
    doubled: body.quantity * 2,
  }));

  it("returns the result with no-store", async () => {
    const res = await handler(new Request("http://x", { method: "POST", body: JSON.stringify({ quantity: 2 }) }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ doubled: 4 });
  });

  it("maps validation errors with field details", async () => {
    const res = await handler(new Request("http://x", { method: "POST", body: JSON.stringify({ quantity: "2" }) }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("VALIDATION");
    expect(Object.keys(body.fields)).toEqual(["quantity"]);
  });

  it("maps malformed JSON to VALIDATION", async () => {
    const res = await handler(new Request("http://x", { method: "POST", body: "{" }));
    expect(res.status).toBe(400);
  });
});

describe("log redaction", () => {
  it("redacts sensitive keys", () => {
    expect(redact({ phone: "+24100000000", otpCode: "123456", route: "otp" })).toEqual({
      phone: "[redacted]",
      otpCode: "[redacted]",
      route: "otp",
    });
  });
});

describe("rate limiting", () => {
  it("allows up to the limit then refuses until the window ends", async () => {
    let now = 0;
    const limiter = new MemoryRateLimiter(() => now);
    const rule = { name: "t", limit: 3, windowSeconds: 900 };
    for (let i = 0; i < 3; i++) expect((await limiter.consume(rule, "k")).allowed).toBe(true);
    const refused = await limiter.consume(rule, "k");
    expect(refused.allowed).toBe(false);
    expect(refused.retryAfterSeconds).toBe(900);
    now = 900_000;
    expect((await limiter.consume(rule, "k")).allowed).toBe(true);
  });

  it("fails closed when the database is unavailable", async () => {
    const client: RpcClient = { rpc: async () => ({ data: null, error: { message: "down" } }) };
    const decision = await new DatabaseRateLimiter(client).consume({ name: "t", limit: 1, windowSeconds: 60 }, "k");
    expect(decision.allowed).toBe(false);
  });

  it("hashes keys so no phone number is stored", async () => {
    const hashed = await hashKey("+24162000000", "pepper");
    expect(hashed).toMatch(/^[0-9a-f]{64}$/);
    expect(hashed).not.toContain("62000000");
  });
});
