import { beforeEach, describe, expect, it, vi } from "vitest";
import { signTicketToken, toBase64Url, publicKeyOf, formatPublicKeys } from "@/lib/crypto/ticket";

const state = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
}));
vi.mock("@/lib/env", () => ({ serverEnv: () => state.env }));

import { acceptedPublicKeys, resetTicketKeys, signTicket, verifyTicket } from "../keys";

const TICKET = "0f8fad5b-d9cb-469f-a165-70867728950e";
const SESSION = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const seed = (n: number) => new Uint8Array(32).fill(n);

beforeEach(() => {
  state.env = { SESSION_ACTIVITY_SECRET: "s".repeat(40), TICKET_KEY_ID: "k1" };
  resetTicketKeys();
});

describe("server ticket keys", () => {
  it("signs and verifies with the development key derived from a server secret", () => {
    const token = signTicket(TICKET, SESSION);
    const result = verifyTicket(token);
    expect(result).toEqual({ ok: true, ticketId: TICKET, sessionId: SESSION, kid: "k1" });
  });

  it("T22: a token signed by another key, or modified, is refused", () => {
    state.env.TICKET_SIGNING_KEY = toBase64Url(seed(1));
    resetTicketKeys();
    const forged = signTicketToken({ ticketId: TICKET, sessionId: SESSION, kid: "k1", privateKey: seed(9) });
    expect(verifyTicket(forged)).toEqual({ ok: false, reason: "bad_signature" });
    const genuine = signTicket(TICKET, SESSION);
    const parts = genuine.split(".");
    parts[1] = "5c1d58a0-7be6-4a5d-9c59-5f7a0f5b1e11";
    expect(verifyTicket(parts.join(".")).ok).toBe(false);
  });

  it("T23: during a rotation both keys are accepted, and an unlisted key is not", () => {
    const oldKey = seed(2);
    const oldToken = signTicketToken({ ticketId: TICKET, sessionId: SESSION, kid: "k1", privateKey: oldKey });
    // The new key signs; the old public key is still published.
    state.env = {
      ...state.env,
      TICKET_SIGNING_KEY: toBase64Url(seed(3)),
      TICKET_KEY_ID: "k2",
      TICKET_PUBLIC_KEYS: `k1:${toBase64Url(publicKeyOf(oldKey))}`,
    };
    resetTicketKeys();
    expect(verifyTicket(oldToken).ok).toBe(true);
    expect(verifyTicket(signTicket(TICKET, SESSION))).toMatchObject({ ok: true, kid: "k2" });
    // Old key withdrawn from the list: its tickets stop working (the end of the rotation).
    state.env = { ...state.env, TICKET_PUBLIC_KEYS: undefined };
    resetTicketKeys();
    expect(verifyTicket(oldToken)).toEqual({ ok: false, reason: "unknown_kid" });
  });

  it("publishes the public keys only (what a phone receives)", () => {
    state.env.TICKET_SIGNING_KEY = toBase64Url(seed(4));
    resetTicketKeys();
    const published = formatPublicKeys(acceptedPublicKeys());
    expect(published).toBe(`k1:${toBase64Url(publicKeyOf(seed(4)))}`);
    expect(published).not.toContain(toBase64Url(seed(4)));
  });
});
