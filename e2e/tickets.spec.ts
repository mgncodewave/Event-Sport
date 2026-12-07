import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";
import { sql } from "./helpers/documents";
import { signInByPhone } from "./helpers/participants";
import { holdSeat } from "./helpers/payments";

/*
 * P08 with the real database: a validated file shows its ticket, it stays after a network cut, and it is gone after
 * sign-out; a file that is not validated has no active ticket; someone else's ticket is a plain 404 (T05).
 * Statuses are moved in the database the way P07 does (payment) and P06 does (validation).
 */
const t = messages.tickets;

async function moveTo(registrationId: string, ...steps: string[]) {
  for (const status of steps) {
    await sql("select private.transition_registration($1::uuid, $2::registration_status, 'e2e_ticket')", [
      registrationId,
      status,
    ]);
  }
}

const ticketOf = async (registrationId: string) =>
  (
    await sql<{ id: string; status: string }>(
      "select id, status::text as status from public.tickets where registration_id = $1 order by issued_at desc",
      [registrationId],
    )
  )[0];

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

test.describe("P08 billet QR avec Supabase @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Full flows run once, on the phone profile");
    test.setTimeout(180_000);
  });

  test("validated file: ticket shown, still shown offline, purged at sign-out", async ({ page, context }) => {
    const file = await holdSeat({ priceFcfa: 0 });
    await moveTo(file.registrationId, "paid", "validated");
    expect((await ticketOf(file.registrationId))?.status).toBe("active");

    await signInByPhone(page, file.account);
    await page.goto("/inscriptions");
    await page
      .getByRole("link", { name: new RegExp(t.list.show) })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`/inscriptions/${file.registrationId}/billet$`));
    await expect(page.getByRole("img", { name: /QR code du billet/ })).toBeVisible();
    await expect(page.getByText(t.status.active, { exact: true })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    await expect.poll(() => storedCount(page)).toBe(1);
    await page.waitForFunction(
      async () =>
        (await caches.has("billet-hors-ligne-v1")) &&
        (await (await caches.open("billet-hors-ligne-v1")).keys()).length > 2,
    );

    // The network is cut: the ticket stays on screen.
    await context.setOffline(true);
    await page.goto(`/inscriptions/${file.registrationId}/billet`);
    await expect(page.getByRole("img", { name: /QR code du billet/ })).toBeVisible();
    await expect(page.getByText(t.offline.banner, { exact: false })).toBeVisible();
    await context.setOffline(false);

    // Sign-out erases it from the phone.
    await page.goto("/profil");
    await page.getByRole("button", { name: messages.auth.signOut, exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect.poll(() => storedCount(page)).toBe(0);
    await expect.poll(() => page.evaluate(() => caches.has("billet-hors-ligne-v1"))).toBe(false);
  });

  test("a file that is not validated has no active ticket (RG-05)", async ({ page }) => {
    const file = await holdSeat({ priceFcfa: 5000 });
    await moveTo(file.registrationId, "paid", "documents_review");
    expect((await ticketOf(file.registrationId))?.status).toBe("pending");
    await signInByPhone(page, file.account);
    await page.goto(`/inscriptions/${file.registrationId}/billet`);
    await expect(page.getByRole("heading", { name: t.pendingTitle })).toBeVisible();
    await expect(page.getByRole("img", { name: /QR code du billet/ })).toHaveCount(0);
    await expect(page.getByText(t.pendingBy.documents_review)).toBeVisible();
  });

  test("T05: somebody else's ticket answers like an unknown one", async ({ page }) => {
    const mine = await holdSeat({ priceFcfa: 0 });
    await moveTo(mine.registrationId, "paid", "validated");
    const ticket = await ticketOf(mine.registrationId);
    const other = await holdSeat({ priceFcfa: 0 });
    await signInByPhone(page, other.account);
    const foreign = await page.request.get(`/api/billets/${ticket!.id}`);
    const unknown = await page.request.get("/api/billets/00000000-0000-4000-8000-000000000000");
    expect(foreign.status()).toBe(404);
    expect(unknown.status()).toBe(404);
    expect(await foreign.json()).toEqual(await unknown.json());
    // The owner of the file reads it (200, token present).
    await page.context().clearCookies();
    await signInByPhone(page, mine.account);
    const own = await page.request.get(`/api/billets/${ticket!.id}`);
    expect(own.status()).toBe(200);
    expect(((await own.json()) as { token: string | null }).token).toMatch(/^v1\./);
  });
});
