import { describe, expect, it } from "vitest";
import { WebhookRejection } from "../provider";
import { assertSignature, signPayload } from "../signature";

const SECRET = "s".repeat(40);
const BODY = '{"event_id":"e1","reference":"ES000000AAAAAAAAAA"}';
const NOW = 1_800_000_000_000;
const ts = String(NOW / 1000);

const reasonOf = (fn: () => void) => {
  try {
    fn();
  } catch (error) {
    if (error instanceof WebhookRejection) return error.reason;
    throw error;
  }
  return null;
};

const check = (over: Partial<Parameters<typeof assertSignature>[0]> = {}) =>
  assertSignature({
    secret: SECRET,
    rawBody: BODY,
    signature: signPayload(SECRET, ts, BODY),
    timestamp: ts,
    now: () => NOW,
    ...over,
  });

describe("signature of a notification (T17)", () => {
  it("accepts a notification signed with the secret, inside the window", () => {
    expect(reasonOf(() => check())).toBeNull();
  });

  it("refuses a missing signature", () => {
    expect(reasonOf(() => check({ signature: null }))).toBe("signature_missing");
  });

  it("refuses a forged signature, a signature of another body, and one that is not hexadecimal", () => {
    expect(reasonOf(() => check({ signature: signPayload("x".repeat(40), ts, BODY) }))).toBe("signature_invalid");
    expect(reasonOf(() => check({ rawBody: BODY + " " }))).toBe("signature_invalid");
    expect(reasonOf(() => check({ signature: "zz-not-hex" }))).toBe("signature_invalid");
    expect(reasonOf(() => check({ signature: "ab" }))).toBe("signature_invalid");
  });

  it("refuses a timestamp more than five minutes away, in the past or in the future (replay)", () => {
    const old = String(NOW / 1000 - 301);
    const future = String(NOW / 1000 + 301);
    expect(reasonOf(() => check({ timestamp: old, signature: signPayload(SECRET, old, BODY) }))).toBe(
      "timestamp_stale",
    );
    expect(reasonOf(() => check({ timestamp: future, signature: signPayload(SECRET, future, BODY) }))).toBe(
      "timestamp_stale",
    );
    const edge = String(NOW / 1000 - 300);
    expect(reasonOf(() => check({ timestamp: edge, signature: signPayload(SECRET, edge, BODY) }))).toBeNull();
  });

  it("refuses a missing or unreadable timestamp before looking at the signature", () => {
    expect(reasonOf(() => check({ timestamp: null }))).toBe("timestamp_invalid");
    expect(reasonOf(() => check({ timestamp: "yesterday" }))).toBe("timestamp_invalid");
    expect(reasonOf(() => check({ timestamp: "1e9" }))).toBe("timestamp_invalid");
  });

  it("does not accept the timestamp being changed after signing", () => {
    const later = String(NOW / 1000 + 10);
    expect(reasonOf(() => check({ timestamp: later }))).toBe("signature_invalid");
  });
});
