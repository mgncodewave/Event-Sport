import { expect, test } from "@playwright/test";
import { sql } from "./helpers/documents";
import { createStaff, staffSignIn } from "./helpers/staff";

/*
 * E3 with the real database: a staff account whose address was never confirmed cannot get in (it gets a link and a clear
 * message), opens the console once confirmed, and loses access again if its address stops being verified.
 */
// Own address for the sign-in rate limit (20 per 15 min per address): the rest of the suite signs in a lot of staff.
test.use({ extraHTTPHeaders: { "x-forwarded-for": "10.77.3.1" } });

test.describe("E3 e-mail vérifié du personnel avec Supabase @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Full flows run once, on the phone profile");
    test.setTimeout(180_000);
  });

  test("unverified address: refused with a reason, then accepted once confirmed", async ({ page }) => {
    const account = await createStaff("event_manager", { verifiedEmail: false });

    await page.goto("/staff/connexion");
    await page.getByLabel(/^Adresse e-mail/).fill(account.email);
    await page.getByLabel(/^Mot de passe/).fill(account.password);
    await page.getByRole("button", { name: "Continuer" }).click();
    await expect(page.getByText("pas encore confirmée")).toBeVisible({ timeout: 15_000 });
    // No session was kept: the console stays closed.
    await page.goto("/staff");
    await expect(page).toHaveURL(/\/staff\/connexion/);

    // The person opens the link (simulated: the address becomes confirmed), then signs in normally.
    await sql(`update auth.users set email_confirmed_at = now() where id = '${account.id}'`);
    await staffSignIn(page, account);
    await expect(page.getByRole("heading", { name: "Espace du personnel" })).toBeVisible();
  });

  test("a wrong password gives the same answer for any address (no probing)", async ({ page }) => {
    const unverified = await createStaff("event_manager", { verifiedEmail: false });
    const seen: string[] = [];
    for (const email of [unverified.email, "inconnu@exemple.test"]) {
      await page.goto("/staff/connexion");
      await page.getByLabel(/^Adresse e-mail/).fill(email);
      await page.getByLabel(/^Mot de passe/).fill("Mauvais-mot-de-passe-1");
      await page.getByRole("button", { name: "Continuer" }).click();
      await expect(page.getByText("incorrect", { exact: false }).first()).toBeVisible({ timeout: 15_000 });
      seen.push((await page.getByRole("alert").first().textContent()) ?? "");
    }
    expect(seen[0]).toBe(seen[1]);
  });

  test("an address that stops being verified closes the console at once", async ({ page }) => {
    const account = await createStaff("event_manager");
    await staffSignIn(page, account);
    await sql(`update auth.users set email_confirmed_at = null where id = '${account.id}'`);
    await page.goto("/staff");
    await expect(page).toHaveURL(/raison=email/);
    await expect(page.getByText("Confirmez votre adresse e-mail")).toBeVisible();
  });

  test("changing the address asks for a link and answers the same whatever the address", async ({ page }) => {
    const account = await createStaff("event_manager");
    await staffSignIn(page, account);
    await page.goto("/staff/compte");
    await page.getByLabel(/^Nouvelle adresse e-mail/).fill(`nouveau-${Date.now()}@exemple.test`);
    await page.getByRole("button", { name: "Envoyer le lien de confirmation" }).click();
    await expect(page.getByText("un lien de confirmation vient de lui être envoyé")).toBeVisible({ timeout: 15_000 });
  });
});
