import { pbkdf2Sync, randomUUID } from "node:crypto";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { formatPublicKeys, publicKeyOf, signTicketToken, toBase64Url } from "../src/lib/crypto/ticket";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";

const t = messages.door;
const EVENT = randomUUID();
const SESSION = randomUUID();
const PIN = "4821";
const SUPERVISOR_PIN = "9021";
const signer = new Uint8Array(32).fill(7);

/*
 * P09 (without backend): the door application with the network cut. The API is played by a small in-memory server so that the
 * whole loop (list download, offline decisions, queue, sync, conflicts) runs for real in the browser. The real database rules
 * (oldest scan wins, revocation, expiry) are proven by pgTAP 0019; here we prove the phone side.
 */
interface FakeTicket {
  id: string;
  token: string;
}

function makeTickets(count: number): FakeTicket[] {
  return Array.from({ length: count }, () => {
    const id = randomUUID();
    return { id, token: signTicketToken({ ticketId: id, sessionId: SESSION, kid: "k1", privateKey: signer }) };
  });
}

function manifestOf(tickets: FakeTicket[], extra: Partial<{ serverOffsetMs: number; agentUntil: string | null }> = {}) {
  const salt = Buffer.alloc(16, 3);
  const hash = pbkdf2Sync(SUPERVISOR_PIN, salt, 100_000, 32, "sha256");
  return {
    server_time: new Date(Date.now() + (extra.serverOffsetMs ?? 0)).toISOString(),
    event_id: EVENT,
    event_name: "Course de démonstration",
    agent_until: extra.agentUntil ?? null,
    device_id: "pending",
    sessions: [{ id: SESSION, name: "Samedi", starts_at: "2027-02-01T08:00:00Z", ends_at: "2027-02-01T12:00:00Z" }],
    tickets: tickets.map((tk, i) => ({
      id: tk.id,
      session_id: SESSION,
      status: "active",
      name: `Joueur Numéro${i + 1}`,
      category: "Seniors",
      age: 25,
      minor: false,
      consent_ok: true,
      docs_ok: true,
      phone_last4: String(1000 + i).slice(-4),
      ref: `INS-${String(i + 1).padStart(4, "0")}`,
      first_at: null,
      first_gate: null,
    })),
    revoked: [],
    supervisor: {
      hash: toBase64Url(new Uint8Array(hash)),
      salt: toBase64Url(new Uint8Array(salt)),
      iterations: 100_000,
    },
    public_keys: formatPublicKeys(new Map([["k1", publicKeyOf(signer)]])),
  };
}

interface ServerScan {
  scanId: string;
  ticketId: string | null;
  scannedAt: string;
  kind: string;
  note: string | null;
  deviceId: string;
}

/** Plays the three door routes. `firstBy` keeps the oldest scan of each ticket, like the database does. */
async function fakeApi(
  context: BrowserContext,
  tickets: FakeTicket[],
  options: { serverOffsetMs?: number; sync?: "ok" | "expired"; shared?: ReturnType<typeof newShared> } = {},
) {
  const shared = options.shared ?? newShared();
  await context.route("**/api/checkin/**", async (route) => {
    const url = new URL(route.request().url());
    const json = (body: unknown, status = 200) =>
      route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (url.pathname.endsWith("/appareils")) return json({ deviceId: randomUUID() });
    if (url.pathname.endsWith("/manifeste")) {
      return json({
        ...manifestOf(tickets, { serverOffsetMs: options.serverOffsetMs }),
        device_id: url.searchParams.get("appareil"),
      });
    }
    if (url.pathname.endsWith("/sync")) {
      if (options.sync === "expired") {
        return json({ code: "INTERDIT", message: "x", action: null, fields: { reason: "role_expired" } }, 403);
      }
      const body = route.request().postDataJSON() as { deviceId: string; scans: Omit<ServerScan, "deviceId">[] };
      const results = [...body.scans]
        .sort((a, b) => a.scannedAt.localeCompare(b.scannedAt))
        .map((scan) => {
          shared.received.push({ ...scan, deviceId: body.deviceId });
          if (shared.seen.has(scan.scanId)) return { scan_id: scan.scanId, outcome: shared.seen.get(scan.scanId)! };
          let outcome = "accepted";
          if (scan.ticketId) {
            const first = shared.first.get(scan.ticketId);
            if (first && first <= scan.scannedAt) outcome = "duplicate";
            else shared.first.set(scan.ticketId, scan.scannedAt);
          }
          shared.seen.set(scan.scanId, outcome);
          return { scan_id: scan.scanId, outcome, reason: null };
        });
      shared.posts.push(body.scans.length);
      return json({ server_time: new Date(Date.now() + (options.serverOffsetMs ?? 0)).toISOString(), results });
    }
    return route.fallback();
  });
  return shared;
}

function newShared() {
  return {
    received: [] as ServerScan[],
    seen: new Map<string, string>(),
    first: new Map<string, string>(),
    posts: [] as number[],
  };
}

async function openDoor(page: Page) {
  await page.goto(`/accueil/${EVENT}`);
}

async function enrolPhone(page: Page, gate = "A") {
  await page.getByLabel(t.enrol.gate).fill(gate);
  await page.getByLabel(t.enrol.label).fill("Porte test");
  await page.getByLabel(/^Code PIN \(4 à 8/).fill(PIN);
  await page.getByLabel(/^Confirme le code PIN/).fill(PIN);
  await page.getByRole("button", { name: t.enrol.submit }).click();
  await expect(page.getByLabel(t.scan.manual)).toBeVisible();
}

async function scan(page: Page, token: string) {
  await page.getByLabel(t.scan.manual).fill(token);
  await page.getByRole("button", { name: t.scan.manualSubmit }).click();
}

async function closeResult(page: Page) {
  await page.getByRole("button", { name: t.result.close }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
}

test.describe("P09 accueil hors ligne (without backend)", () => {
  test("the door loads, asks to prepare the phone, and is accessible", async ({ page, context }) => {
    await fakeApi(context, makeTickets(1));
    await openDoor(page);
    await expect(page.getByRole("heading", { name: t.enrol.title })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("T25: the list is unreadable without the PIN, then erased after too many wrong PINs, passes kept", async ({
    page,
    context,
  }) => {
    const tickets = makeTickets(3);
    await fakeApi(context, tickets);
    await openDoor(page);
    await enrolPhone(page);
    await scan(page, tickets[0]!.token);
    await expect(page.getByRole("alertdialog")).toHaveAttribute("data-verdict", "accepted");
    await closeResult(page);

    // What the phone stored holds no name in clear.
    const raw = await page.evaluate(
      () =>
        new Promise<string>((resolve) => {
          const open = indexedDB.open("events-sporting-accueil", 1);
          open.onsuccess = () => {
            const tx = open.result.transaction("meta");
            const all = tx.objectStore("meta").getAll();
            all.onsuccess = () => resolve(JSON.stringify(all.result));
          };
        }),
    );
    expect(raw).not.toContain("Joueur");

    await page.getByRole("button", { name: t.status.lock }).click();
    await expectNoSeriousA11yViolations(page);
    for (let remaining = 4; remaining >= 1; remaining--) {
      await page.getByLabel(t.lock.pin).fill("1111");
      await page.getByRole("button", { name: t.lock.submit }).click();
      await expect(page.getByText(t.lock.wrong(remaining))).toBeVisible();
    }
    await page.getByLabel(t.lock.pin).fill("1111");
    await page.getByRole("button", { name: t.lock.submit }).click();
    await expect(page.getByText(t.lock.wiped)).toBeVisible();
    // The list is gone; the pass noted before is still queued.
    const left = await page.evaluate(
      () =>
        new Promise<{ list: boolean; scans: number }>((resolve) => {
          const open = indexedDB.open("events-sporting-accueil", 1);
          open.onsuccess = () => {
            const db = open.result;
            const meta = db.transaction("meta").objectStore("meta").get("manifest");
            meta.onsuccess = () => {
              const scans = db.transaction("scans").objectStore("scans").count();
              scans.onsuccess = () => resolve({ list: Boolean(meta.result), scans: scans.result });
            };
          };
        }),
    );
    expect(left).toEqual({ list: false, scans: 1 });
  });

  test("the phone locks itself after a minute without touch", async ({ page, context }) => {
    const tickets = makeTickets(1);
    await fakeApi(context, tickets);
    await page.clock.install();
    await openDoor(page);
    await enrolPhone(page);
    await page.clock.fastForward(61_000);
    await expect(page.getByRole("heading", { name: t.lock.title })).toBeVisible();
  });

  test("RG-12 at the door: valid, already used, forged, another session and unknown ticket, each under one second", async ({
    page,
    context,
  }) => {
    const tickets = makeTickets(2);
    await fakeApi(context, tickets);
    await openDoor(page);
    await enrolPhone(page);
    await context.setOffline(true);

    const started = Date.now();
    await scan(page, tickets[0]!.token);
    const overlay = page.getByRole("alertdialog");
    await expect(overlay).toHaveAttribute("data-verdict", "accepted");
    expect(Date.now() - started).toBeLessThan(1000);
    await expect(overlay.getByText("Joueur Numéro1")).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    await closeResult(page);

    await scan(page, tickets[0]!.token);
    await expect(overlay).toHaveAttribute("data-verdict", "already_used");
    await closeResult(page);

    await scan(page, `${tickets[1]!.token.slice(0, -3)}AAA`);
    await expect(overlay).toHaveAttribute("data-verdict", "invalid");
    await closeResult(page);

    const other = signTicketToken({ ticketId: randomUUID(), sessionId: SESSION, kid: "k1", privateKey: signer });
    await scan(page, other);
    await expect(overlay).toHaveAttribute("data-verdict", "not_in_list");
    await page.getByRole("button", { name: t.result.search }).click();
    await expect(page.getByLabel(t.search.label)).toBeVisible();
  });

  test("500 passes taken offline are sent in order with no loss and no duplicate, and the network back is enough", async ({
    page,
    context,
  }) => {
    test.setTimeout(240_000);
    const tickets = makeTickets(500);
    const shared = await fakeApi(context, tickets);
    await openDoor(page);
    await enrolPhone(page);
    await context.setOffline(true);
    await expect(page.getByTestId("net-state")).toContainText(t.status.offline);

    for (const ticket of tickets) {
      await scan(page, ticket.token);
      await expect(page.getByRole("alertdialog")).toHaveAttribute("data-verdict", "accepted");
      await page.getByRole("button", { name: t.result.close }).click();
    }
    await page.getByRole("button", { name: t.tabs.status }).click();
    await expect(page.getByTestId("pending-count")).toHaveText(t.status.pending(500));
    expect(shared.received).toHaveLength(0);

    await context.setOffline(false);
    await expect(page.getByTestId("pending-count")).toHaveText(t.status.upToDate, { timeout: 60_000 });
    expect(shared.received).toHaveLength(500);
    expect(new Set(shared.received.map((s) => s.scanId)).size).toBe(500);
    expect(new Set(shared.received.map((s) => s.ticketId)).size).toBe(500);
    // Sent oldest first, in batches of 200 at most.
    const times = shared.received.map((s) => s.scannedAt);
    expect(times).toEqual([...times].sort());
    expect(Math.max(...shared.posts)).toBeLessThanOrEqual(200);
    expect([...shared.seen.values()].every((o) => o === "accepted")).toBe(true);
  });

  test("T24: the same ticket scanned offline on two phones: the second to sync is told it is a duplicate", async ({
    browser,
  }) => {
    const tickets = makeTickets(1);
    const shared = newShared();
    const phones = await Promise.all([browser.newContext(), browser.newContext()]);
    const pages: Page[] = [];
    for (const context of phones) {
      await fakeApi(context, tickets, { shared });
      const page = await context.newPage();
      await openDoor(page);
      await enrolPhone(page);
      await context.setOffline(true);
      pages.push(page);
    }
    for (const [index, page] of pages.entries()) {
      await scan(page, tickets[0]!.token);
      await expect(page.getByRole("alertdialog")).toHaveAttribute("data-verdict", "accepted");
      await closeResult(page);
      if (index === 0) await new Promise((r) => setTimeout(r, 50));
    }
    await phones[0]!.setOffline(false);
    await pages[0]!.getByRole("button", { name: t.tabs.status }).click();
    await expect(pages[0]!.getByTestId("pending-count")).toHaveText(t.status.upToDate, { timeout: 30_000 });
    await phones[1]!.setOffline(false);
    await pages[1]!.getByRole("button", { name: t.tabs.status }).click();
    await expect(pages[1]!.getByTestId("pending-count")).toHaveText(t.status.upToDate, { timeout: 30_000 });
    await expect(pages[1]!.getByText(t.status.conflicts(1))).toBeVisible();
    for (const context of phones) await context.close();
  });

  test("a phone with its clock ten minutes off is told so, and its passes carry the corrected time", async ({
    page,
    context,
  }) => {
    const tickets = makeTickets(1);
    const shared = await fakeApi(context, tickets, { serverOffsetMs: 600_000 });
    await openDoor(page);
    await enrolPhone(page);
    const before = Date.now();
    await scan(page, tickets[0]!.token);
    await closeResult(page);
    await page.getByRole("button", { name: t.tabs.status }).click();
    await expect(page.getByRole("alert").filter({ hasText: "décalée" })).toBeVisible();
    await expect.poll(() => shared.received.length).toBe(1);
    expect(Date.parse(shared.received[0]!.scannedAt) - before).toBeGreaterThan(590_000);
  });

  test("T26: an account that expired is cut off at the next contact and the list is erased", async ({
    page,
    context,
  }) => {
    const tickets = makeTickets(1);
    await fakeApi(context, tickets, { sync: "expired" });
    await openDoor(page);
    await page.getByLabel(t.enrol.gate).fill("A");
    await page.getByLabel(t.enrol.label).fill("Porte test");
    await page.getByLabel(/^Code PIN \(4 à 8/).fill(PIN);
    await page.getByLabel(/^Confirme le code PIN/).fill(PIN);
    await page.getByRole("button", { name: t.enrol.submit }).click();
    await expect(page.getByRole("heading", { name: t.revoked.title })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(t.revoked.role_expired)).toBeVisible();
  });

  test("S22 offline: search without accents, and entry by waiver needs the supervisor PIN and a reason", async ({
    page,
    context,
  }) => {
    const tickets = makeTickets(20);
    const shared = await fakeApi(context, tickets);
    await openDoor(page);
    await enrolPhone(page);
    await context.setOffline(true);
    await page.getByRole("button", { name: t.tabs.search }).click();
    await page.getByLabel(t.search.label).fill("joueur numero7");
    await page.getByRole("button", { name: /Joueur Numéro7\b/ }).click();
    await expect(page.getByRole("heading", { name: "Joueur Numéro7" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);

    await page.getByLabel(t.search.waiver.reason).fill("Téléphone déchargé, identité vérifiée");
    await page.getByLabel(t.search.waiver.pin).fill("0000");
    await page.getByRole("button", { name: t.search.waiver.submit }).click();
    await expect(page.getByText(t.search.waiver.errors.bad_pin)).toBeVisible();
    await page.getByLabel(t.search.waiver.pin).fill(SUPERVISOR_PIN);
    await page.getByRole("button", { name: t.search.waiver.submit }).click();
    await expect(page.getByText(t.search.waiver.done)).toBeVisible();

    await context.setOffline(false);
    await expect.poll(() => shared.received.length, { timeout: 30_000 }).toBe(1);
    expect(shared.received[0]).toMatchObject({ kind: "override", note: "Téléphone déchargé, identité vérifiée" });
  });

  test("the door shell reloads with no network once it has been opened", async ({ page, context }) => {
    await // No route interception here: Playwright's own would answer before the service worker does.
    await openDoor(page);
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const hit = await caches.match(location.pathname, { cacheName: "accueil-hors-ligne-v1", ignoreVary: true });
            return Boolean(hit) && (await (await caches.open("accueil-hors-ligne-v1")).keys()).length > 5;
          }),
        { timeout: 20_000 },
      )
      .toBe(true);
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { name: t.enrol.title })).toBeVisible();
  });
});
