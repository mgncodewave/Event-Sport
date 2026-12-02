import { describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import type { E164 } from "@/lib/phone";
import { MemoryRateLimiter } from "@/lib/rate-limit";
import { requestLoginCode, verifyLoginCode, type OtpDeps } from "@/server/auth/otp";

const phone: E164 = "+24162000001";

function setup(overrides: Partial<OtpDeps> = {}) {
  let clock = Date.UTC(2026, 11, 2, 10, 0, 0);
  const sent = new Map<string, Date>();
  const issued = new Map<string, string>();
  const deps: OtpDeps = {
    limiter: new MemoryRateLimiter(() => clock),
    pepper: "fake-pepper-for-unit-tests-000000000000",
    allowedCountryCodes: ["241"],
    now: () => clock,
    sends: { lastSent: async () => sent.get("last") ?? null },
    auth: {
      sendCode: vi.fn(async (to: E164) => {
        issued.set(to, "123456");
        sent.set("last", new Date(clock));
        return { ok: true as const };
      }),
      // Like Supabase: a code works once.
      verifyCode: vi.fn(async (to: E164, code: string) => {
        const ok = issued.get(to) === code;
        if (ok) issued.delete(to);
        return { ok };
      }),
    },
    ...overrides,
  };
  return { deps, advance: (seconds: number) => (clock += seconds * 1000) };
}

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return error instanceof AppError ? `${error.code}:${Object.values(error.fields ?? {}).join(",")}` : "unexpected";
  }
};

describe("login code request (doc 09 §6.1, T03)", () => {
  it("sends a code and asks to wait 60 s before resending", async () => {
    const { deps } = setup();
    await expect(requestLoginCode(deps, { phone, ip: "1.2.3.4" })).resolves.toEqual({
      sent: true,
      resendAfterSeconds: 60,
    });
  });

  it("refuses a second send within 60 s", async () => {
    const { deps } = setup();
    await requestLoginCode(deps, { phone, ip: "1.2.3.4" });
    expect(await codeOf(requestLoginCode(deps, { phone, ip: "1.2.3.4" }))).toMatch(/^TROP_DE_REQUETES/);
  });

  it("allows 3 sends per 15 minutes per number", async () => {
    const { deps, advance } = setup();
    for (let i = 0; i < 3; i++) {
      expect(await codeOf(requestLoginCode(deps, { phone, ip: `10.0.0.${i}` }))).toBe("ok");
      advance(61);
    }
    expect(await codeOf(requestLoginCode(deps, { phone, ip: "10.0.0.9" }))).toMatch(/^TROP_DE_REQUETES/);
  });

  it("blocks a burst from one IP after 20 numbers in an hour", async () => {
    const { deps } = setup();
    for (let i = 0; i < 20; i++) {
      const other = `+2416200${String(i).padStart(4, "0")}` as E164;
      expect(await codeOf(requestLoginCode(deps, { phone: other, ip: "9.9.9.9" }))).toBe("ok");
    }
    expect(await codeOf(requestLoginCode(deps, { phone: "+24166666666", ip: "9.9.9.9" }))).toMatch(/^TROP_DE_REQUETES/);
  });

  it("refuses numbers outside the allowed countries", async () => {
    const { deps } = setup();
    expect(await codeOf(requestLoginCode(deps, { phone: "+2348012345678", ip: "1.1.1.1" }))).toBe(
      "VALIDATION:pays_non_pris_en_charge",
    );
  });

  it("reports SMS unavailability (budget reached) without detail", async () => {
    const { deps } = setup({
      auth: { sendCode: async () => ({ ok: false, kind: "sms_unavailable" }), verifyCode: async () => ({ ok: false }) },
    });
    expect(await codeOf(requestLoginCode(deps, { phone, ip: "1.1.1.1" }))).toMatch(/^SERVICE_INDISPONIBLE/);
  });
});

describe("login code verification (T01)", () => {
  it("accepts the right code once, then refuses its reuse", async () => {
    const { deps } = setup();
    await requestLoginCode(deps, { phone, ip: "1.1.1.1" });
    expect(await codeOf(verifyLoginCode(deps, { phone, code: "123456" }))).toBe("ok");
    expect(await codeOf(verifyLoginCode(deps, { phone, code: "123456" }))).toBe("VALIDATION:code_invalide");
  });

  it("refuses a wrong code", async () => {
    const { deps } = setup();
    await requestLoginCode(deps, { phone, ip: "1.1.1.1" });
    expect(await codeOf(verifyLoginCode(deps, { phone, code: "000000" }))).toBe("VALIDATION:code_invalide");
  });

  it("refuses an expired code (after 10 minutes), even if Auth would accept it", async () => {
    const { deps, advance } = setup();
    await requestLoginCode(deps, { phone, ip: "1.1.1.1" });
    advance(601);
    expect(await codeOf(verifyLoginCode(deps, { phone, code: "123456" }))).toBe("VALIDATION:code_invalide");
    expect(deps.auth.verifyCode).not.toHaveBeenCalled();
  });

  it("locks the number after 5 attempts, even with the right code", async () => {
    const { deps, advance } = setup();
    await requestLoginCode(deps, { phone, ip: "1.1.1.1" });
    for (let i = 0; i < 5; i++) await codeOf(verifyLoginCode(deps, { phone, code: "000000" }));
    expect(await codeOf(verifyLoginCode(deps, { phone, code: "123456" }))).toMatch(/^TROP_DE_REQUETES/);
    advance(15 * 60);
    await requestLoginCode(deps, { phone, ip: "1.1.1.1" });
    expect(await codeOf(verifyLoginCode(deps, { phone, code: "123456" }))).toBe("ok");
  });

  it("rejects malformed codes before calling Auth", async () => {
    const { deps } = setup();
    expect(await codeOf(verifyLoginCode(deps, { phone, code: "12ab56" }))).toBe("VALIDATION:format");
  });
});
