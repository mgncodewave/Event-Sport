import { describe, expect, it } from "vitest";
import { MemoryRateLimiter } from "@/lib/rate-limit";
import { signWebhook } from "@/lib/standard-webhooks";
import { MockSmsProvider } from "@/server/sms/provider";
import { handleSendSmsHook, type SendHookDeps } from "@/server/sms/send-hook";
import { isGsm7, loginCodeSms } from "@/server/sms/templates";
import { generateRecoveryCodes, hashRecoveryCode, normalizeRecoveryCode } from "@/server/auth/recovery-codes";

const secret = "v1,whsec_ZmFrZS1zZWNyZXQtZm9yLWxvY2FsLWRldi1vbmx5";

async function signed(body: unknown) {
  const raw = JSON.stringify(body);
  const at = Math.floor(Date.now() / 1000);
  const headers = new Headers({
    "webhook-id": "msg_x",
    "webhook-timestamp": String(at),
    "webhook-signature": await signWebhook(secret, "msg_x", at, raw),
  });
  return { headers, raw };
}

function deps(overrides: Partial<SendHookDeps> = {}) {
  const provider = new MockSmsProvider([]);
  const alerts: string[] = [];
  const recorded: string[] = [];
  const d: SendHookDeps = {
    secret,
    provider,
    limiter: new MemoryRateLimiter(),
    pepper: "fake-pepper-for-unit-tests-000000000000",
    allowedCountryCodes: ["241"],
    dailyBudget: 4,
    recordSend: async (hash) => void recorded.push(hash),
    alert: async (event) => void alerts.push(event),
    ...overrides,
  };
  return { d, provider, alerts, recorded };
}

const payload = (phone: string) => ({ user: { id: "u1", phone }, sms: { otp: "654321" } });

describe("login code SMS template", () => {
  it("names the organisation, warns, has no link and fits one GSM-7 segment", () => {
    const text = loginCodeSms("654321");
    expect(text).toContain("Events Sporting");
    expect(text).not.toMatch(/Sporting 241/);
    expect(text).toContain("Ne le communique jamais");
    expect(text).not.toMatch(/https?:|www\./);
    expect(isGsm7(text)).toBe(true);
    expect(text.length).toBeLessThanOrEqual(160);
  });
});

describe("Send SMS hook", () => {
  it("sends the code through the provider and records the send (hashed number)", async () => {
    const { d, provider, recorded } = deps();
    const { headers, raw } = await signed(payload("24162000001"));
    expect((await handleSendSmsHook(d, headers, raw)).status).toBe(200);
    expect(provider.messagesFor("+24162000001")[0]?.body).toContain("654321");
    expect(recorded[0]).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejects an unsigned call", async () => {
    const { d, provider } = deps();
    const raw = JSON.stringify(payload("24162000001"));
    expect((await handleSendSmsHook(d, new Headers(), raw)).status).toBe(401);
    expect(provider.messagesFor("+24162000001")).toHaveLength(0);
  });

  it("refuses a number outside the allowed countries", async () => {
    const { d } = deps();
    const { headers, raw } = await signed(payload("2348012345678"));
    expect((await handleSendSmsHook(d, headers, raw)).status).toBe(400);
  });

  it("alerts at 50 % of the daily budget and blocks at 100 % (T03)", async () => {
    const { d, alerts } = deps();
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      const { headers, raw } = await signed(payload(`2416200000${i}`));
      statuses.push((await handleSendSmsHook(d, headers, raw)).status);
    }
    expect(statuses).toEqual([200, 200, 200, 200, 500]);
    expect(alerts).toEqual(["sms_budget_half", "sms_budget_exhausted"]);
  });
});

describe("MFA recovery codes", () => {
  it("generates 10 distinct readable codes and hashes them consistently", async () => {
    const codes = generateRecoveryCodes();
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) expect(code).toMatch(/^[2-9A-HJKMNP-Z]{5}-[2-9A-HJKMNP-Z]{5}$/);
    const pepper = "fake-pepper-for-unit-tests-000000000000";
    const [first] = codes;
    expect(await hashRecoveryCode(first!.toLowerCase().replace("-", " "), pepper)).toBe(
      await hashRecoveryCode(first!, pepper),
    );
    expect(normalizeRecoveryCode("abcde fghjk")).toBe("ABCDE-FGHJK");
  });
});
