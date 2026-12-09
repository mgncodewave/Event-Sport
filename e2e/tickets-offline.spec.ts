import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { publicKeyOf, signTicketToken, toBase64Url } from "../src/lib/crypto/ticket";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";

const t = messages.tickets;
const SHELL_CACHE = "billet-hors-ligne-v1";

/*
 * P08 (without backend): the ticket is shown from what the phone stored, with no network, checked against the public
 * keys it holds; it is gone after sign-out; a QR that does not verify is never shown as valid (T22 offline).
 * The stored record is written the way the app writes it (IndexedDB "events-sporting-billets"), signed here with a
 * throw-away key: the page itself never sees a private key.
 */
function storedTicket(options: { registrationId: string; forged?: boolean }) {
  const ticketId = randomUUID();
  const sessionId = randomUUID();
  const signer = new Uint8Array(32).fill(7);
  const other = new Uint8Array(32).fill(8);
  const token = signTicketToken({
    ticketId,
    sessionId,
    kid: "k1",
    privateKey: options.forged ? other : signer,
  });
  return {
    ticketId,
    registrationId: options.registrationId,
    status: "active",
    token,
    publicKeys: `k1:${toBase64Url(publicKeyOf(signer))}`,
    participantName: "Awa Test",
    categoryLabel: "Seniors",
    eventName: "Course de démonstration",
    venue: "Stade de démonstration",
    sessionName: "Séance 1",
    sessionStartsAt: "2027-02-01T08:00:00.000Z",
    fetchedAt: "2026-12-07T10:00:00.000Z",
    storedAt: "2026-12-07T10:00:00.000Z",
  };
}

async function seed(page: Page, record: ReturnType<typeof storedTicket>) {
  await page.evaluate(
    (value) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("events-sporting-billets", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("tickets", { keyPath: "registrationId" });
        open.onsuccess = () => {
          const tx = open.result.transaction("tickets", "readwrite");
          tx.objectStore("tickets").put(value);
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
        open.onerror = () => reject(open.error);
      }),
    record,
  );
}

async function storedCount(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const open = indexedDB.open("events-sporting-billets", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("tickets", { keyPath: "registrationId" });
        open.onsuccess = () => {
          const count = open.result.transaction("tickets").objectStore("tickets").count();
          count.onsuccess = () => {
            open.result.close();
            resolve(count.result);
          };
        };
      }),
  );
}

test.describe("P08 billet hors ligne (without backend)", () => {
  test("nothing stored: the page says so, with no serious accessibility violation", async ({ page }) => {
    await page.goto(`/billet-hors-ligne?id=${randomUUID()}`);
    await expect(page.getByRole("heading", { name: t.offline.noneTitle })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("a stored ticket is drawn, survives a network cut, and is purged at sign-in", async ({ page, context }) => {
    const registrationId = randomUUID();
    await page.goto(`/billet-hors-ligne?id=${registrationId}`);
    await seed(page, storedTicket({ registrationId }));
    // The offline copy of the page is filled while online.
    await page.waitForFunction(
      async (name) => (await caches.has(name)) && (await (await caches.open(name)).keys()).length > 2,
      SHELL_CACHE,
    );
    await page.reload();
    const qr = page.getByRole("img", { name: /QR code du billet de Awa Test/ });
    await expect(qr).toBeVisible();
    await expect(page.getByText(t.status.active, { exact: true })).toBeVisible();
    await expectNoSeriousA11yViolations(page);

    // Network cut: the ticket page of the file cannot load, the phone falls back to the stored copy.
    await context.setOffline(true);
    await page.goto(`/inscriptions/${registrationId}/billet`);
    await expect(page).toHaveURL(new RegExp(`/billet-hors-ligne\\?id=${registrationId}`));
    await expect(page.getByRole("img", { name: /QR code du billet de Awa Test/ })).toBeVisible();
    await context.setOffline(false);

    // Sign-in page = signed-out phone: ticket and offline copy are erased.
    await page.goto("/connexion");
    await expect.poll(() => storedCount(page)).toBe(0);
    await expect.poll(() => page.evaluate((name) => caches.has(name), SHELL_CACHE)).toBe(false);
    await page.goto(`/billet-hors-ligne?id=${registrationId}`);
    await expect(page.getByRole("heading", { name: t.offline.noneTitle })).toBeVisible();
  });

  test("T22 offline: a ticket signed by another key is not shown as valid", async ({ page }) => {
    const registrationId = randomUUID();
    await page.goto(`/billet-hors-ligne?id=${registrationId}`);
    await seed(page, storedTicket({ registrationId, forged: true }));
    await page.reload();
    await expect(page.getByText(t.check.bad)).toBeVisible();
    await expect(page.getByRole("img", { name: /QR code du billet/ })).toHaveCount(0);
  });
});
