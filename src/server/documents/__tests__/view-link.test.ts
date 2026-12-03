import { describe, expect, it } from "vitest";
import { linkKey, signViewLink, verifyViewLink } from "../view-link";

const key = linkKey({ SESSION_ACTIVITY_SECRET: "s".repeat(32) });
const DOC = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const NOW = 1_800_000_000;

describe("signed link to open a document (doc 09 §7.3)", () => {
  it("opens the document it was made for, for the person it was made for", () => {
    expect(verifyViewLink(key, signViewLink(key, DOC, USER, NOW), DOC, USER, NOW + 10)).toEqual({ ok: true });
  });

  it("stops working after 5 minutes (T14)", () => {
    const link = signViewLink(key, DOC, USER, NOW);
    expect(verifyViewLink(key, link, DOC, USER, NOW + 300)).toEqual({ ok: true });
    expect(verifyViewLink(key, link, DOC, USER, NOW + 301)).toEqual({ ok: false, reason: "expired" });
  });

  it("is useless for another document or another account", () => {
    const link = signViewLink(key, DOC, USER, NOW);
    expect(verifyViewLink(key, link, "33333333-3333-4333-8333-333333333333", USER, NOW)).toEqual({
      ok: false,
      reason: "mismatch",
    });
    expect(verifyViewLink(key, link, DOC, "44444444-4444-4444-8444-444444444444", NOW)).toEqual({
      ok: false,
      reason: "mismatch",
    });
  });

  it("is refused when anything was changed", () => {
    const link = signViewLink(key, DOC, USER, NOW);
    const [payload, signature] = link.split(".");
    const longer = Buffer.from(JSON.stringify({ d: DOC, u: USER, e: NOW + 99_999 })).toString("base64url");
    expect(verifyViewLink(key, `${longer}.${signature}`, DOC, USER, NOW).ok).toBe(false);
    expect(verifyViewLink(key, `${payload}.${signature?.replace(/.$/, "A")}`, DOC, USER, NOW).ok).toBe(false);
    expect(verifyViewLink(key, "", DOC, USER, NOW)).toEqual({ ok: false, reason: "malformed" });
    expect(verifyViewLink(key, "a.b.c", DOC, USER, NOW)).toEqual({ ok: false, reason: "malformed" });
  });

  it("is refused when signed with another key", () => {
    const other = linkKey({ SESSION_ACTIVITY_SECRET: "x".repeat(32) });
    expect(verifyViewLink(key, signViewLink(other, DOC, USER, NOW), DOC, USER, NOW)).toEqual({
      ok: false,
      reason: "signature",
    });
  });

  it("uses its own secret when there is one, and a derived key (never the raw secret) when there is not", () => {
    const own = linkKey({ DOCUMENT_LINK_SECRET: "d".repeat(32), SESSION_ACTIVITY_SECRET: "s".repeat(32) });
    expect(own.equals(key)).toBe(false);
    expect(key.equals(Buffer.from("s".repeat(32)))).toBe(false);
    expect(linkKey({ SESSION_ACTIVITY_SECRET: "s".repeat(32) }).equals(key)).toBe(true);
  });
});
