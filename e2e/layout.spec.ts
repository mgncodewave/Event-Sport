import { expect, test } from "@playwright/test";
import { expectNoLayoutProblems } from "./layout";
import { createStaff, SEED_EVENT_ID, staffSignIn } from "./helpers/staff";

/** The widths where layouts change: phone, small tablet, a laptop with the side menu, the usual laptop sizes. */
const WIDTHS = [
  { width: 360, height: 740 },
  { width: 768, height: 900 },
  { width: 1024, height: 700 },
  { width: 1266, height: 590 },
  { width: 1536, height: 864 },
] as const;

test.describe("Layout holds at every width", () => {
  // The two projects only differ by their device profile: sizes are set here, so one run is enough.
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "desktop", "Sizes are set by the test itself");
  });

  test("public pages (home, lists, legal, sign-in, 404)", async ({ page }) => {
    test.setTimeout(120_000);
    for (const size of WIDTHS) {
      await page.setViewportSize(size);
      for (const path of [
        "/",
        "/evenements",
        "/mentions-legales",
        "/aide",
        "/confidentialite",
        "/connexion",
        "/staff/connexion",
        "/pas-une-page",
      ]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await test.step(`${path} at ${size.width} px`, () => expectNoLayoutProblems(page));
      }
    }
  });

  test("events of the public catalog @supabase", async ({ page }) => {
    for (const size of WIDTHS) {
      await page.setViewportSize(size);
      for (const path of ["/evenements/exemple-tournoi-jeunes", "/evenements/exemple-open-basketball"]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await test.step(`${path} at ${size.width} px`, () => expectNoLayoutProblems(page));
      }
    }
  });

  test("back-office screens @supabase", async ({ page }) => {
    test.setTimeout(240_000);
    const manager = await createStaff("event_manager");
    await staffSignIn(page, manager, "/staff");
    for (const size of WIDTHS) {
      await page.setViewportSize(size);
      for (const path of [
        "/staff",
        "/staff/aide",
        "/staff/evenements",
        "/staff/evenements/nouveau",
        `/staff/evenements/${SEED_EVENT_ID}`,
        `/staff/evenements/${SEED_EVENT_ID}/modifier`,
        `/staff/evenements/${SEED_EVENT_ID}/apercu`,
        `/staff/evenements/${SEED_EVENT_ID}/equipe`,
        `/staff/evenements/${SEED_EVENT_ID}/participants`,
        `/staff/evenements/${SEED_EVENT_ID}/risques`,
      ]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        await test.step(`${path} at ${size.width} px`, () => expectNoLayoutProblems(page));
      }
    }
    // Every back-office page offers help on itself: the button lands on the matching section of the help center.
    await page.goto(`/staff/evenements/${SEED_EVENT_ID}/risques`);
    await page.getByRole("link", { name: "Aide sur cette page" }).click();
    await expect(page).toHaveURL(/\/staff\/aide#risques$/);
    await expect(page.getByRole("heading", { name: /Risques et incidents/ })).toBeVisible();
  });
});
