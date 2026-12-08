import { describe, expect, it } from "vitest";
import { readActivity, signActivity } from "@/lib/activity-cookie";
import { formatGabon, isAllowedCountry, maskPhone, parseAllowedCodes, parseGabonNational } from "@/lib/phone";
import { isPrefetchRequest } from "@/lib/prefetch";
import {
  checkSession,
  effectiveLastActivity,
  isRecentAuthentication,
  sessionRules,
  strictestRule,
} from "@/lib/session-policy";
import { signWebhook, verifyWebhook } from "@/lib/standard-webhooks";
import { isDeskPath, safeNextPath, isStaffPath } from "@/server/auth/staff-paths";
import { authenticatedAt } from "@/server/auth/claims";

describe("phone (M01-01)", () => {
  it.each([
    ["62 97 86 04", "+24162978604"],
    ["62978604", "+24162978604"],
    ["062.97.86.04", "+24162978604"],
    ["+241 62 97 86 04", "+24162978604"],
    ["0024162978604", "+24162978604"],
    ["07 12 34 56", "+24107123456"],
  ])("parses %s", (input, expected) => expect(parseGabonNational(input)).toBe(expected));

  it.each(["6297860", "629786041", "abcdefgh", "", "+33612345678"])("rejects %s", (input) =>
    expect(parseGabonNational(input)).toBeNull(),
  );

  it("allows only configured calling codes", () => {
    const codes = parseAllowedCodes("241, 33");
    expect(isAllowedCountry("+24162978604", codes)).toBe(true);
    expect(isAllowedCountry("+33612345678", codes)).toBe(true);
    expect(isAllowedCountry("+2348012345678", codes)).toBe(false);
  });

  it("masks and formats", () => {
    expect(maskPhone("+24162978604")).toBe("+241 62 •• •• 04");
    expect(formatGabon("+24162978604")).toBe("+241 62 97 86 04");
  });
});

describe("standard webhooks", () => {
  const secret = "v1,whsec_ZmFrZS1zZWNyZXQtZm9yLWxvY2FsLWRldi1vbmx5";
  const now = 1_800_000_000;
  const headersFor = async (body: string, at = now, id = "msg_1") =>
    new Headers({
      "webhook-id": id,
      "webhook-timestamp": String(at),
      "webhook-signature": await signWebhook(secret, id, at, body),
    });

  it("accepts a valid signature", async () => {
    await expect(verifyWebhook(secret, await headersFor("{}"), "{}", () => now * 1000)).resolves.toBeUndefined();
  });
  it("rejects a tampered body", async () => {
    await expect(verifyWebhook(secret, await headersFor("{}"), '{"a":1}', () => now * 1000)).rejects.toThrow(
      "bad signature",
    );
  });
  it("rejects an old message (replay)", async () => {
    await expect(verifyWebhook(secret, await headersFor("{}", now - 600), "{}", () => now * 1000)).rejects.toThrow(
      "out of range",
    );
  });
  it("rejects missing headers and a wrong secret", async () => {
    await expect(verifyWebhook(secret, new Headers(), "{}", () => now * 1000)).rejects.toThrow("missing headers");
    const other = "v1,whsec_b3RoZXItZmFrZS1zZWNyZXQtMDAwMDAwMDA=";
    await expect(verifyWebhook(other, await headersFor("{}"), "{}", () => now * 1000)).rejects.toThrow("bad signature");
  });
});

describe("session policy (doc 09 §6.3, T04)", () => {
  const t0 = 1_800_000_000;
  it("participant: 30 days, no inactivity limit", () => {
    const rule = strictestRule([]);
    expect(checkSession(rule, t0, t0, t0 + 29 * 86400).ok).toBe(true);
    expect(checkSession(rule, t0, t0, t0 + 31 * 86400)).toEqual({ ok: false, reason: "expired" });
  });
  it("finance: 8 h and 15 min of inactivity", () => {
    const rule = strictestRule(["finance"]);
    expect(checkSession(rule, t0, t0 + 100, t0 + 100 + 14 * 60).ok).toBe(true);
    expect(checkSession(rule, t0, t0 + 100, t0 + 100 + 16 * 60)).toEqual({ ok: false, reason: "idle" });
    expect(checkSession(rule, t0, t0 + 8 * 3600, t0 + 8 * 3600 + 1)).toEqual({ ok: false, reason: "expired" });
  });
  it("a fresh sign-in is activity: a stale stamp from a previous session does not end the new one", () => {
    const rule = strictestRule(["event_manager"]);
    const previousSession = t0 - 3 * 3600;
    expect(checkSession(rule, t0, previousSession, t0 + 5).ok).toBe(true);
    expect(checkSession(rule, t0, previousSession, t0 + 31 * 60)).toEqual({ ok: false, reason: "idle" });
  });
  it("the strictest role wins", () => {
    expect(strictestRule(["event_manager", "platform_admin"])).toEqual({
      maxAgeSeconds: sessionRules.platform_admin.maxAgeSeconds,
      idleSeconds: 15 * 60,
      requiresAal2: true,
    });
    expect(strictestRule(["door_agent"]).requiresAal2).toBe(false);
  });
  it("critical actions need an authentication less than 5 minutes old", () => {
    expect(isRecentAuthentication(t0, t0 + 299)).toBe(true);
    expect(isRecentAuthentication(t0, t0 + 301)).toBe(false);
  });
  it("authentication time comes from amr timestamps, unknown fails closed", () => {
    expect(
      authenticatedAt({
        sub: "x",
        amr: [
          { method: "otp", timestamp: 10 },
          { method: "totp", timestamp: 20 },
        ],
      }),
    ).toBe(20);
    expect(authenticatedAt({ sub: "x", amr: ["otp"] })).toBeNull();
  });
});

describe("activity cookie", () => {
  const secret = "fake-activity-secret-for-unit-tests-0000";
  it("round-trips and rejects forgeries", async () => {
    const value = await signActivity(secret, 1234);
    expect(await readActivity(secret, value)).toBe(1234);
    expect(await readActivity(secret, value.replace("1234", "9999"))).toBeNull();
    expect(await readActivity("another-secret-of-at-least-32-characters", value)).toBeNull();
    expect(await readActivity(secret, "garbage")).toBeNull();
  });
});

describe("staff paths and redirects", () => {
  it("gates the console but not its login page", () => {
    expect(isStaffPath("/staff")).toBe(true);
    expect(isStaffPath("/staff/evenements")).toBe(true);
    expect(isStaffPath("/api/staff/roles")).toBe(true);
    expect(isStaffPath("/staff/connexion")).toBe(false);
    expect(isStaffPath("/profil")).toBe(false);
  });
  it("leaves the document routes to their own refusal and log: the inactivity of the staff is checked in getAuthContext (X1-05)", () => {
    expect(isStaffPath("/api/documents/0b000000-0000-4000-8000-000000000001/view")).toBe(false);
    expect(isStaffPath("/api/documents/upload-url")).toBe(false);
  });
  it("opens only the cash desk to door agents (SMS sign-in, D-043)", () => {
    expect(isDeskPath("/staff/guichet")).toBe(true);
    expect(isDeskPath("/staff/evenements/0e000000-0000-4000-8000-000000000001/guichet")).toBe(true);
    expect(isDeskPath("/staff/evenements/0e000000-0000-4000-8000-000000000001/guichet/recu/abc")).toBe(true);
    expect(isDeskPath("/staff/evenements/0e000000-0000-4000-8000-000000000001/paiements")).toBe(false);
    expect(isDeskPath("/staff/guichetx")).toBe(false);
    expect(isDeskPath("/staff")).toBe(false);
  });
  it("refuses open redirects", () => {
    expect(safeNextPath("/staff/evenements")).toBe("/staff/evenements");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
  });
});

describe("inactivity of the staff, on every route (X1-05)", () => {
  const finance = strictestRule(["finance"]); // 15 minutes
  const t0 = 1_800_000_000;

  it("never reads a missing or forged cookie as 'active': the session counts as idle since it was opened", () => {
    expect(effectiveLastActivity(finance, null, t0)).toBe(t0);
    expect(checkSession(finance, t0, effectiveLastActivity(finance, null, t0), t0 + 16 * 60)).toEqual({
      ok: false,
      reason: "idle",
    });
  });

  it("uses the signed cookie when there is one, and ignores it for a role without an inactivity limit", () => {
    expect(effectiveLastActivity(finance, t0 + 600, t0)).toBe(t0 + 600);
    expect(effectiveLastActivity(strictestRule(["participant"]), null, t0)).toBeNull();
    expect(checkSession(strictestRule(["participant"]), t0, null, t0 + 20 * 86400).ok).toBe(true);
  });

  it("a request that says it is a prefetch is still a request to gate, only not one to count as activity", () => {
    expect(isPrefetchRequest(new Headers({ "next-router-prefetch": "1" }))).toBe(true);
    expect(isPrefetchRequest(new Headers({ purpose: "prefetch" }))).toBe(true);
    expect(isPrefetchRequest(new Headers({ accept: "text/html" }))).toBe(false);
  });

  it("the proxy no longer skips any request on a header chosen by the sender", async () => {
    const { config } = await import("@/proxy");
    expect(config.matcher).toHaveLength(1);
    const [matcher] = config.matcher as unknown[];
    expect(typeof matcher, "a plain pattern, without a `missing` condition on headers").toBe("string");
    expect(String(matcher)).not.toMatch(/prefetch/i);
  });
});
