import { ed25519 } from "@noble/curves/ed25519.js";
import { describe, expect, it } from "vitest";
import {
  formatPublicKeys,
  fromBase64Url,
  hashTicketToken,
  parsePublicKeys,
  publicKeyOf,
  signTicketToken,
  toBase64Url,
  verifyTicketToken,
} from "../ticket";

const TICKET = "0b5c1d52-9c1e-4f43-8c36-6a3a7a1d9e01";
const SESSION = "a4e7a2c0-33b2-4a4c-9d3b-2c9d5a1f7b10";

function keyPair(seedByte: number) {
  const privateKey = new Uint8Array(32).fill(seedByte);
  return { privateKey, publicKey: publicKeyOf(privateKey) };
}
const one = keyPair(1);
const two = keyPair(2);
const keysOf = (...pairs: [string, Uint8Array][]) => new Map(pairs);

describe("signed ticket tokens (T22)", () => {
  const token = signTicketToken({ ticketId: TICKET, sessionId: SESSION, kid: "k1", privateKey: one.privateKey });

  it("verifies a valid token and gives back the identifiers", () => {
    expect(verifyTicketToken(token, keysOf(["k1", one.publicKey]))).toEqual({
      ok: true,
      ticketId: TICKET,
      sessionId: SESSION,
      kid: "k1",
    });
  });

  it("is deterministic and holds no personal data: five parts, opaque identifiers only", () => {
    expect(signTicketToken({ ticketId: TICKET, sessionId: SESSION, kid: "k1", privateKey: one.privateKey })).toBe(
      token,
    );
    const parts = token.split(".");
    expect(parts).toHaveLength(5);
    expect(parts[0]).toBe("v1");
    expect(token.length).toBeLessThan(160);
    expect(token).toMatch(/^[A-Za-z0-9._-]+$/);
  });

  it("refuses a token whose identifiers were changed (the signature covers them)", () => {
    const [v, , session, kid, sig] = token.split(".") as [string, string, string, string, string];
    const other = toBase64Url(new Uint8Array(16).fill(7));
    expect(verifyTicketToken([v, other, session, kid, sig].join("."), keysOf(["k1", one.publicKey]))).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("refuses a token signed with another key, even when it claims the same kid", () => {
    const forged = signTicketToken({ ticketId: TICKET, sessionId: SESSION, kid: "k1", privateKey: two.privateKey });
    expect(verifyTicketToken(forged, keysOf(["k1", one.publicKey]))).toEqual({ ok: false, reason: "bad_signature" });
  });

  it("refuses a bit flipped anywhere in the signature", () => {
    const parts = token.split(".");
    const signature = fromBase64Url(parts[4]!)!;
    signature[10] = signature[10]! ^ 1;
    parts[4] = toBase64Url(signature);
    expect(verifyTicketToken(parts.join("."), keysOf(["k1", one.publicKey]))).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("refuses an unknown kid", () => {
    const signed = signTicketToken({ ticketId: TICKET, sessionId: SESSION, kid: "k9", privateKey: one.privateKey });
    expect(verifyTicketToken(signed, keysOf(["k1", one.publicKey]))).toEqual({ ok: false, reason: "unknown_kid" });
  });

  it("refuses a kid swapped by the attacker (the signature covers the kid)", () => {
    const parts = token.split(".");
    parts[3] = "k2";
    expect(verifyTicketToken(parts.join("."), keysOf(["k1", one.publicKey], ["k2", two.publicKey]))).toEqual({
      ok: false,
      reason: "bad_signature",
    });
  });

  it("accepts old and new tickets while two keys are published (rotation, T23)", () => {
    const oldToken = token;
    const newToken = signTicketToken({ ticketId: TICKET, sessionId: SESSION, kid: "k2", privateKey: two.privateKey });
    const both = keysOf(["k1", one.publicKey], ["k2", two.publicKey]);
    expect(verifyTicketToken(oldToken, both).ok).toBe(true);
    expect(verifyTicketToken(newToken, both).ok).toBe(true);
    // Once the old key is retired, its tickets are refused and the new ones stay good.
    const onlyNew = keysOf(["k2", two.publicKey]);
    expect(verifyTicketToken(oldToken, onlyNew)).toEqual({ ok: false, reason: "unknown_kid" });
    expect(verifyTicketToken(newToken, onlyNew).ok).toBe(true);
  });

  it("never throws on hostile input", () => {
    const keys = keysOf(["k1", one.publicKey]);
    for (const hostile of [
      "",
      "v1",
      "v1....",
      "v2.a.b.k1.c",
      "x.a.b.k1.c",
      "v1.!!.@@.k1.##",
      `${token}.extra`,
      token.slice(0, -4),
      "v1." + "A".repeat(400),
      "\u0000".repeat(10),
    ]) {
      const result = verifyTicketToken(hostile, keys);
      expect(result.ok).toBe(false);
    }
    expect(verifyTicketToken("v2.a.b.k1.c", keys)).toEqual({ ok: false, reason: "unsupported_version" });
  });

  it("matches a standard Ed25519 verification of the signed text", () => {
    const [v, t, s, kid, sig] = token.split(".") as [string, string, string, string, string];
    expect(ed25519.verify(fromBase64Url(sig)!, new TextEncoder().encode(`${v}.${t}.${s}.${kid}`), one.publicKey)).toBe(
      true,
    );
  });

  it("rejects an invalid key or identifier at signing time", () => {
    expect(() =>
      signTicketToken({ ticketId: "not-a-uuid", sessionId: SESSION, kid: "k1", privateKey: one.privateKey }),
    ).toThrow();
    expect(() =>
      signTicketToken({ ticketId: TICKET, sessionId: SESSION, kid: "a.b", privateKey: one.privateKey }),
    ).toThrow();
    expect(() =>
      signTicketToken({ ticketId: TICKET, sessionId: SESSION, kid: "k1", privateKey: new Uint8Array(31) }),
    ).toThrow();
  });
});

describe("public key lists and hashing", () => {
  it("round-trips a list of public keys", () => {
    const list = formatPublicKeys(keysOf(["k1", one.publicKey], ["k2", two.publicKey]));
    const parsed = parsePublicKeys(list);
    expect(Array.from(parsed.keys())).toEqual(["k1", "k2"]);
    expect(parsed.get("k2")).toEqual(two.publicKey);
  });

  it("refuses a damaged list instead of dropping a key", () => {
    expect(() => parsePublicKeys("k1:AAAA")).toThrow(/invalid public key/);
    expect(() => parsePublicKeys("k1")).toThrow();
    expect(() => parsePublicKeys("bad kid:" + toBase64Url(one.publicKey))).toThrow();
    expect(parsePublicKeys("").size).toBe(0);
  });

  it("hashes a token to 64 hex characters, stable and different per token", async () => {
    const a = await hashTicketToken("v1.a");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashTicketToken("v1.a")).toBe(a);
    expect(await hashTicketToken("v1.b")).not.toBe(a);
  });
});
