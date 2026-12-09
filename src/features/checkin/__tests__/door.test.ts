import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { formatPublicKeys, publicKeyOf, signTicketToken, toBase64Url } from "@/lib/crypto/ticket";
import { open } from "../crypto";
import { buildIndex, decide } from "../decide";
import {
  enrol,
  endSession,
  installManifest,
  measureOffset,
  MAX_PIN_ATTEMPTS,
  pendingCount,
  recordWaiver,
  scanToken,
  syncQueue,
  unlock,
  unlockWithoutList,
  type PostSync,
} from "../door";
import * as store from "../store";
import type { Manifest, ManifestTicket } from "../types";

const SESSION = "55555555-0000-4000-8000-000000000901";
const OTHER_SESSION = "55555555-0000-4000-8000-000000000902";
const EVENT = "eeeeeeee-0000-4000-8000-0000000009e1";
const DEVICE = "dddddddd-0000-4000-8000-000000000001";
const privateKey = new Uint8Array(32).fill(7);
const kid = "k1";

function uuid(n: number): string {
  return `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
}
const tokenOf = (n: number, session = SESSION) =>
  signTicketToken({ ticketId: uuid(n), sessionId: session, kid, privateKey });

function ticket(n: number, over: Partial<ManifestTicket> = {}): ManifestTicket {
  return {
    id: uuid(n),
    session_id: SESSION,
    status: "active",
    name: `Joueur Numéro${n}`,
    category: "Seniors",
    age: 25,
    minor: false,
    consent_ok: true,
    docs_ok: true,
    phone_last4: "0001",
    ref: `INS-${n}`,
    first_at: null,
    first_gate: null,
    ...over,
  };
}

function manifest(tickets: ManifestTicket[], revoked: string[] = []): Manifest {
  return {
    server_time: new Date().toISOString(),
    event_id: EVENT,
    event_name: "Exemple",
    agent_until: null,
    device_id: DEVICE,
    sessions: [{ id: SESSION, name: "Samedi", starts_at: "2026-12-20T09:00:00Z", ends_at: "2026-12-20T13:00:00Z" }],
    tickets,
    revoked,
    supervisor: null,
    public_keys: formatPublicKeys(new Map([[kid, publicKeyOf(privateKey)]])),
  };
}

async function freshDevice(pin = "4821") {
  await store.wipeAll();
  await enrol({ deviceId: DEVICE, eventId: EVENT, eventName: "Exemple", label: "Porte A", gate: "A", pin });
  const key = await unlockWithoutList(pin);
  if (!key) throw new Error("pin not accepted");
  return key;
}

beforeEach(async () => {
  await store.wipeAll();
});

describe("the decision at the door (RG-12)", () => {
  const used = new Map<string, { at: string; gate: string }>();
  const index = buildIndex(
    manifest(
      [
        ticket(1),
        ticket(2, { status: "used", first_at: "2026-12-20T09:00:00Z", first_gate: "B" }),
        ticket(3, { minor: true, consent_ok: false }),
        ticket(4, { status: "pending" }),
        ticket(5, { session_id: OTHER_SESSION }),
      ],
      [uuid(9)],
    ),
  );
  const decideFor = (n: number, session = SESSION) => decide(tokenOf(n, session), index, used, SESSION);

  it("accepts a good ticket of the right session", () => {
    expect(decideFor(1).verdict).toBe("accepted");
  });
  it("refuses a forged or garbage code before anything else", () => {
    expect(decide("v1.AAAA.BBBB.k1.CCCC", index, used, SESSION)).toMatchObject({ verdict: "invalid" });
    expect(decide(`${tokenOf(1).slice(0, -3)}AAA`, index, used, SESSION)).toMatchObject({
      verdict: "invalid",
      why: "bad_signature",
    });
    expect(decide("hello", index, used, SESSION).verdict).toBe("invalid");
  });
  it("sends an authentic ticket absent from the list to the search screen, and tells a revoked one", () => {
    expect(decideFor(77).verdict).toBe("not_in_list");
    expect(decideFor(9).verdict).toBe("revoked");
  });
  it("tells a ticket already used, with the time and the gate of the first pass", () => {
    expect(decideFor(2)).toMatchObject({ verdict: "already_used", gate: "B", at: "2026-12-20T09:00:00Z" });
  });
  it("makes a minor without consent and a file not validated wait, never an automatic entry", () => {
    expect(decideFor(3)).toMatchObject({ verdict: "waiting", why: "consent_missing" });
    expect(decideFor(4)).toMatchObject({ verdict: "waiting", why: "not_validated" });
  });
  it("refuses a ticket of another session", () => {
    expect(decideFor(5, OTHER_SESSION).verdict).toBe("wrong_session");
  });
});

describe("the PIN protects the list (T25)", () => {
  it("never writes the list in clear and opens it only with the PIN", async () => {
    const key = await freshDevice();
    await installManifest(key, manifest([ticket(1)]), null);
    const sealed = await store.readSealedManifest();
    expect(JSON.stringify(sealed)).not.toContain("Joueur");
    expect(JSON.stringify(await store.readMeta())).not.toContain("Joueur");
    const unlocked = await unlock("4821");
    expect(unlocked.status).toBe("ok");
    const wrongKey = await unlockWithoutList("0000");
    expect(wrongKey).toBeNull();
    if (sealed) expect(await open(key, { ...sealed, data: `${sealed.data.slice(0, -2)}AA` })).toBeNull();
  });

  it("counts wrong PINs, then erases the list but keeps the unsent passes", async () => {
    const key = await freshDevice();
    const session = await installManifest(key, manifest([ticket(1)]), null);
    await scanToken(session, tokenOf(1), SESSION, "A");
    for (let i = 1; i < MAX_PIN_ATTEMPTS; i++) {
      expect(await unlock("1111")).toEqual({ status: "wrong", remaining: MAX_PIN_ATTEMPTS - i });
    }
    expect(await unlock("1111")).toEqual({ status: "wiped" });
    expect(await store.readSealedManifest()).toBeNull();
    expect((await store.readMeta())?.verifier).toBeNull();
    expect(await unlock("4821")).toEqual({ status: "wiped" }); // even the right PIN no longer opens anything
    expect(await pendingCount()).toBe(1);
  });

  it("the counter survives a reload and a good PIN resets it", async () => {
    const key = await freshDevice();
    await installManifest(key, manifest([ticket(1)]), null);
    await unlock("1111");
    await unlock("2222");
    expect((await store.readMeta())?.failedAttempts).toBe(2);
    expect((await unlock("4821")).status).toBe("ok");
    expect((await store.readMeta())?.failedAttempts).toBe(0);
  });

  it("ends the session: list erased, everything erased when nothing is waiting", async () => {
    const key = await freshDevice();
    const session = await installManifest(key, manifest([ticket(1)]), null);
    expect(await endSession()).toEqual({ keptScans: 0 });
    expect(await store.readMeta()).toBeNull();
    const again = await installManifestAfterEnrol();
    await scanToken(again, tokenOf(1), SESSION, "A");
    expect(await endSession()).toEqual({ keptScans: 1 });
    expect(await store.readSealedManifest()).toBeNull();
    expect(session.pending).toBe(0);
  });
});

async function installManifestAfterEnrol() {
  const key = await freshDevice();
  return installManifest(key, manifest([ticket(1)]), null);
}

describe("the queue of passes and the sync (RG-13)", () => {
  /** A server that remembers scan ids: sending twice changes nothing; passes are applied oldest first. */
  function fakeServer() {
    const seen = new Map<string, { n: number; at: string }>();
    const firstOf = new Map<string, string>();
    const order: string[] = [];
    const post: PostSync = async (body) => {
      const sorted = [...body.scans].sort((a, b) => a.scannedAt.localeCompare(b.scannedAt));
      const results = sorted.map((s) => {
        if (!seen.has(s.scanId)) {
          seen.set(s.scanId, { n: seen.size, at: s.scannedAt });
          order.push(s.scanId);
        }
        const outcome =
          s.ticketId && firstOf.has(s.ticketId) && firstOf.get(s.ticketId) !== s.scanId ? "duplicate" : "accepted";
        if (s.ticketId && !firstOf.has(s.ticketId)) firstOf.set(s.ticketId, s.scanId);
        return { scan_id: s.scanId, outcome: outcome as "accepted" | "duplicate", reason: null };
      });
      return { ok: true as const, data: { server_time: new Date().toISOString(), results } };
    };
    return { post, seen, order };
  }

  // 500 IndexedDB writes: slow on an entry-level laptop when the whole suite runs in parallel.
  it(
    "keeps 500 passes taken offline, sends them all, in order, none lost, none doubled",
    { timeout: 30_000 },
    async () => {
      const key = await freshDevice();
      const tickets = Array.from({ length: 500 }, (_, i) => ticket(i + 1));
      const session = await installManifest(key, manifest(tickets), null);
      let accepted = 0;
      for (let i = 1; i <= 500; i++) {
        const out = await scanToken(session, tokenOf(i), SESSION, "A");
        if (out.verdict.verdict === "accepted") accepted++;
      }
      expect(accepted).toBe(500);
      expect(await pendingCount()).toBe(500);
      // a second pass of the same ticket on this phone is refused at once, with no network
      expect((await scanToken(session, tokenOf(10), SESSION, "A")).verdict.verdict).toBe("already_used");
      const queued = await store.listScans();
      expect(queued.map((s) => s.scannedAt)).toEqual([...queued.map((s) => s.scannedAt)].sort());

      const server = fakeServer();
      // first attempt: the network fails halfway (second batch), nothing is lost
      let calls = 0;
      const flaky: PostSync = async (body) => (++calls === 2 ? { ok: false, offline: true } : server.post(body));
      const first = await syncQueue(session, flaky);
      expect(first.status).toBe("offline");
      expect(await pendingCount()).toBe(501 - 200);
      const second = await syncQueue(session, server.post);
      expect(second).toMatchObject({ status: "done" });
      expect(await pendingCount()).toBe(0);
      // 501 scans = 500 accepted + 1 refused repeat; every id reached the server exactly once
      expect(server.seen.size).toBe(501);
      expect(new Set(server.order).size).toBe(501);
    },
  );

  it("detects a pass accepted here but refused by the server (same ticket on two phones)", async () => {
    const key = await freshDevice();
    const session = await installManifest(key, manifest([ticket(1)]), null);
    await scanToken(session, tokenOf(1), SESSION, "A");
    const post: PostSync = async (body) => ({
      ok: true,
      data: {
        server_time: new Date().toISOString(),
        results: body.scans.map((s) => ({ scan_id: s.scanId, outcome: "duplicate" as const, reason: "already_used" })),
      },
    });
    expect(await syncQueue(session, post)).toMatchObject({ status: "done", conflicts: 1 });
  });

  it("stops and reports when the server revokes the device or the account", async () => {
    const key = await freshDevice();
    const session = await installManifest(key, manifest([ticket(1)]), null);
    await scanToken(session, tokenOf(1), SESSION, "A");
    const post: PostSync = async () => ({ ok: false, reason: "device_revoked" });
    expect(await syncQueue(session, post)).toEqual({ status: "revoked", reason: "device_revoked" });
    expect(await pendingCount()).toBe(1);
  });

  it("measures the clock drift against the server and stamps passes with the corrected time", async () => {
    expect(
      measureOffset(
        "2026-12-20T10:00:10.000Z",
        Date.parse("2026-12-20T09:59:59.000Z"),
        Date.parse("2026-12-20T10:00:01.000Z"),
      ),
    ).toBe(10_000);
    const key = await freshDevice();
    const session = await installManifest(key, manifest([ticket(1)]), 600_000);
    const before = Date.now();
    await scanToken(session, tokenOf(1), SESSION, "A");
    const [scan] = await store.listScans();
    expect(Date.parse(scan?.scannedAt ?? "") - before).toBeGreaterThan(599_000);
  });
});

describe("the account of the agent ends by itself (T26)", () => {
  it("refuses to open after the end of the account, with no network, and erases the list", async () => {
    const key = await freshDevice();
    await installManifest(
      key,
      { ...manifest([ticket(1)]), agent_until: new Date(Date.now() - 60_000).toISOString() },
      null,
    );
    expect(await unlock("4821")).toEqual({ status: "expired" });
    expect(await store.readSealedManifest()).toBeNull();
  });
  it("opens while the account is valid", async () => {
    const key = await freshDevice();
    await installManifest(
      key,
      { ...manifest([ticket(1)]), agent_until: new Date(Date.now() + 3_600_000).toISOString() },
      null,
    );
    expect((await unlock("4821")).status).toBe("ok");
  });
});

describe("entry by waiver offline (S22)", () => {
  async function pinRecord(pin: string) {
    const salt = new Uint8Array(16).fill(3);
    const iterations = 100_000;
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, [
      "deriveBits",
    ]);
    const bits = new Uint8Array(
      await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, material, 256),
    );
    return { hash: toBase64Url(bits), salt: toBase64Url(salt), iterations };
  }

  it("needs the supervisor PIN and a reason, then records a flagged entry", async () => {
    const key = await freshDevice();
    const withPin: Manifest = { ...manifest([ticket(1)]), supervisor: await pinRecord("9021") };
    const session = await installManifest(key, withPin, null);
    const base = { ticketId: uuid(1), sessionId: SESSION, gate: "A" };
    expect(await recordWaiver(session, { ...base, reason: "ok", supervisorPin: "9021" })).toEqual({
      ok: false,
      why: "reason_required",
    });
    expect(
      await recordWaiver(session, { ...base, reason: "Billet perdu, identité vérifiée", supervisorPin: "0000" }),
    ).toEqual({ ok: false, why: "bad_pin" });
    expect(await pendingCount()).toBe(0);
    expect(
      await recordWaiver(session, { ...base, reason: "Billet perdu, identité vérifiée", supervisorPin: "9021" }),
    ).toEqual({ ok: true });
    const [scan] = await store.listScans();
    expect(scan).toMatchObject({ kind: "override", note: "Billet perdu, identité vérifiée", ticketId: uuid(1) });
  });

  it("is impossible when no supervisor PIN was set for the event", async () => {
    const key = await freshDevice();
    const session = await installManifest(key, manifest([ticket(1)]), null);
    expect(
      await recordWaiver(session, {
        ticketId: uuid(1),
        sessionId: SESSION,
        gate: "A",
        reason: "Billet perdu",
        supervisorPin: "1234",
      }),
    ).toEqual({ ok: false, why: "no_supervisor" });
  });
});
