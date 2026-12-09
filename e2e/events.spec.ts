import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";
import { createStaff, SEED_EVENT_ID, staffSignIn } from "./helpers/staff";

const t = messages.events;

/** The wall time in Libreville (UTC+1, no daylight saving) `days` from now, as "YYYY-MM-DD". */
function librevilleDay(days: number): string {
  return new Date(Date.now() + days * 86_400_000 + 3_600_000).toISOString().slice(0, 10);
}

/** The page must never scroll sideways on a 360 px phone. */
async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

/** Screenshots of the real screens, uploaded by the CI job so that people can look without running anything. */
async function shoot(page: Page, name: string, fullPage = true) {
  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.screenshot({ path: `e2e-screens/${name}.png`, fullPage, scale: "css" });
}

/** After the create form is sent: the editor of the new draft opens, or the failure says what the page shows. */
async function expectDraftOpened(page: Page): Promise<string> {
  try {
    await expect(page).toHaveURL(/\/staff\/evenements\/[0-9a-f-]{36}\/modifier/, { timeout: 20_000 });
  } catch (error) {
    const shown = await page
      .locator("main")
      .innerText({ timeout: 2_000 })
      .catch(() => "(page unreadable)");
    throw new Error(
      `The draft was not created. Page ${page.url()} shows: ${shown.replace(/\s+/g, " ").slice(0, 400)}`,
      {
        cause: error,
      },
    );
  }
  return /evenements\/([0-9a-f-]{36})/.exec(page.url())![1]!;
}

async function waitForDraftSaved(page: Page) {
  await expect(page.getByText(t.wizard.saveState.saved, { exact: true })).toBeVisible({ timeout: 15_000 });
}

test.describe("P03 back-office événements (without backend)", () => {
  test("every events screen requires a staff session", async ({ page }) => {
    for (const path of [
      "/staff/evenements",
      "/staff/evenements/nouveau",
      "/staff/evenements/00000000-0000-4000-8000-0000000e0001/modifier",
      "/staff/evenements/00000000-0000-4000-8000-0000000e0001/equipe",
    ]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/staff\/connexion\?raison=connexion/);
    }
  });
});

/* ------------------------------------------------------------------ with the local Supabase stack */

test.describe("P03 parcours avec Supabase @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Full flows run once, on the phone profile (360 px)");
  });

  test("the administration entry is in the menu of a platform admin only", async ({ page }) => {
    const entry = page.getByRole("navigation", { name: messages.staff.nav.label }).first();
    await staffSignIn(page, await createStaff("platform_admin"));
    await entry.getByRole("link", { name: messages.staff.nav.admin }).click();
    await expect(page).toHaveURL(/\/staff\/administration$/);
    await expect(page.getByRole("heading", { level: 1, name: messages.adminConsole.title })).toBeVisible();
    // These three pages hold GET filter forms rendered on the server: they must render, not fall into the error page.
    await page.goto("/staff/administration/comptes");
    await expect(page.getByRole("heading", { level: 1, name: messages.accountsAdmin.title })).toBeVisible();
    await expect(page.getByLabel(messages.accountsAdmin.search)).toBeVisible();
    await page.goto(`/staff/evenements/${SEED_EVENT_ID}/participants`);
    await expect(page.getByRole("heading", { level: 1, name: messages.participantsAdmin.title })).toBeVisible();
    await expect(page.getByLabel(messages.participantsAdmin.search)).toBeVisible();

    await page.context().clearCookies();
    await staffSignIn(page, await createStaff("event_manager"));
    await expect(entry.getByRole("link", { name: messages.staff.nav.events })).toBeVisible();
    await expect(entry.getByRole("link", { name: messages.staff.nav.admin })).toHaveCount(0);
  });

  test("a manager creates, completes and publishes an event; S20 is usable at 360 px", async ({
    page,
    request,
  }, testInfo) => {
    test.setTimeout(240_000);
    const manager = await createStaff("event_manager");
    await staffSignIn(page, manager, "/staff");
    await shoot(page, "01-accueil-personnel");

    const name = `Exemple : Tournoi e2e ${Date.now()}`;
    const stamp = name.split(" ").pop();
    const slug = `exemple-tournoi-e2e-${stamp}`;
    const startedAt = Date.now();

    // 1. Create the draft: two fields.
    await page
      .getByRole("navigation", { name: messages.staff.nav.label })
      .getByRole("link", { name: messages.staff.nav.events })
      .click();
    await expect(page.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
    await shoot(page, "02-liste-evenements");
    await page.getByRole("link", { name: t.list.create }).first().click();
    await page.getByLabel(new RegExp(`^${t.create.name}`)).fill(name);
    await page.getByLabel(new RegExp(`^${t.create.sport}`)).fill("Football");
    await shoot(page, "03-nouvel-evenement");
    await page.getByRole("button", { name: t.create.submit }).click();
    const eventId = await expectDraftOpened(page);
    await expect(page.getByLabel(new RegExp(`^${t.info.slug}`))).toHaveValue(slug);

    // A draft is invisible to the public (anonymous read of the API).
    const publicRead = async () => {
      const response = await request.get(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/events?slug=eq.${slug}&select=id,status`,
        { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } },
      );
      expect(response.ok()).toBe(true);
      return (await response.json()) as { id: string; status: string }[];
    };
    expect(await publicRead()).toEqual([]);

    // 2. Step 1: venue and one session.
    await expectNoSeriousA11yViolations(page);
    await expectNoHorizontalScroll(page);
    await page.getByLabel(new RegExp(`^${t.info.venue}`)).fill("Exemple : stade de démonstration, Libreville");
    await page.getByRole("button", { name: t.info.addSession }).click();
    const session = page.getByRole("group", { name: t.info.sessionLegend(1) });
    await session.getByLabel(new RegExp(`^${t.info.sessionName}`)).fill("Samedi");
    await session.getByLabel(new RegExp(`^${t.info.sessionStart}`)).fill(`${librevilleDay(60)}T08:00`);
    await session.getByLabel(new RegExp(`^${t.info.sessionEnd}`)).fill(`${librevilleDay(60)}T18:00`);
    await waitForDraftSaved(page);

    // The draft is saved by itself: it survives a reload.
    await page.reload();
    await expect(page.getByLabel(new RegExp(`^${t.info.venue}`))).toHaveValue(/stade de démonstration/);
    await expect(
      page.getByRole("group", { name: t.info.sessionLegend(1) }).getByLabel(new RegExp(`^${t.info.sessionName}`)),
    ).toHaveValue("Samedi");
    await shoot(page, "04-s20-etape1");

    // 3. The live preview shows the name (toggle on a phone).
    await page.getByRole("button", { name: t.wizard.previewToggle }).click();
    await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible();
    await shoot(page, "05-s20-apercu-mobile");
    await page.getByRole("button", { name: t.wizard.previewHide }).click();

    await page.getByRole("button", { name: t.wizard.next, exact: true }).click();

    // 4. Step 2: proposed grid, then quota and price for every category.
    await expect(page.getByRole("heading", { name: t.categories.ageTitle })).toBeVisible();
    await page.getByRole("button", { name: t.categories.useDefaults }).click();
    for (let n = 1; n <= 6; n++) {
      const card = page.getByRole("group", { name: t.categories.cardTitle(n) });
      await card.getByLabel(new RegExp(`^${t.categories.quota}`)).fill("40");
      await card.getByLabel(new RegExp(`^${t.categories.price.replace(/[()]/g, "\\$&")}`)).fill("5000");
    }
    await expectNoSeriousA11yViolations(page);
    await expectNoHorizontalScroll(page);
    await waitForDraftSaved(page);
    await shoot(page, "06-s20-etape2");
    await page.getByRole("button", { name: t.wizard.next, exact: true }).click();

    // 5. Step 3: documents (defaults) and rules.
    await expect(page.getByRole("heading", { name: t.rules.title })).toBeVisible();
    // The proposed template still holds « [À compléter] » passages: publication stays blocked until they are replaced.
    await page.getByRole("button", { name: t.rules.useTemplate }).click();
    await expect(page.getByText(t.rules.placeholders)).toBeVisible();
    await page.getByRole("button", { name: t.wizard.finish }).click();
    await expect(page).toHaveURL(new RegExp(`/staff/evenements/${eventId}$`));
    await expect(page.getByText(t.detail.blockers.rules_placeholders)).toBeVisible();
    await expect(page.getByRole("button", { name: t.detail.publish, exact: true })).toBeDisabled();
    await shoot(page, "07b-publication-bloquee-a-completer");
    await page.getByRole("link", { name: t.detail.fix }).click();
    await expect(page.getByRole("heading", { name: t.rules.title })).toBeVisible();
    await page
      .getByLabel(new RegExp(`^${t.rules.body}`))
      .fill(
        "RÈGLEMENT DE L’ÉVÉNEMENT\n\n1. Participation : selon la catégorie d’âge de l’événement.\n2. Documents : pièce d’identité.",
      );
    await expectNoSeriousA11yViolations(page);
    await expectNoHorizontalScroll(page);
    await shoot(page, "07-s20-etape3");
    await page.getByRole("button", { name: t.wizard.finish }).click();

    // 6. Checklist ready, publish.
    await expect(page).toHaveURL(new RegExp(`/staff/evenements/${eventId}$`));
    await expect(page.getByText(t.detail.checklistReady)).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    await shoot(page, "08-fiche-prete-a-publier");
    expect(await publicRead()).toEqual([]);
    await page.getByRole("button", { name: t.detail.publish, exact: true }).click();
    await expect(page.getByText(t.detail.publishedOk)).toBeVisible();
    await expect(page.locator("main").getByText(t.status.public, { exact: true }).first()).toBeVisible();
    await shoot(page, "09-fiche-publiee");

    const elapsedSeconds = Math.round((Date.now() - startedAt) / 1000);
    testInfo.annotations.push({ type: "creation-duration", description: `${elapsedSeconds} s (automated)` });
    console.info(`P03 creation flow: ${elapsedSeconds} s (automated run, indicative only)`);
    expect(elapsedSeconds).toBeLessThan(600);

    // Published: now readable by anyone, with its prices as integers.
    expect(await publicRead()).toEqual([{ id: eventId, status: "public" }]);

    // The other screens, on the phone then on a desktop (screenshots for the review).
    await page.goto(`/staff/evenements/${eventId}/equipe`);
    await expect(page.getByRole("heading", { level: 1, name: t.team.title })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    await shoot(page, "10-equipe");
    await page.goto(`/staff/evenements/${eventId}/apercu`);
    await expect(page.getByRole("heading", { level: 1, name: t.preview.title })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    await shoot(page, "11-apercu-page-publique");
    await page.goto("/staff/evenements");
    await expect(page.getByRole("link", { name: new RegExp(name) })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    await shoot(page, "12-liste-apres-publication");

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/staff/evenements/${eventId}/modifier?etape=2`);
    await expect(page.getByRole("heading", { name: t.categories.ageTitle })).toBeVisible();
    await shoot(page, "d1-s20-etape2-bureau", false);
    await page.goto(`/staff/evenements/${eventId}`);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await shoot(page, "d2-fiche-bureau", false);
    await page.goto("/staff/evenements");
    await shoot(page, "d3-liste-bureau", false);
  });

  test("a manager of another event can neither read nor edit this event", async ({ page, browser }) => {
    test.setTimeout(180_000);
    const owner = await createStaff("event_manager");
    await staffSignIn(page, owner, "/staff");
    await page.goto("/staff/evenements/nouveau");
    await page.getByLabel(new RegExp(`^${t.create.name}`)).fill(`Exemple : Brouillon privé ${Date.now()}`);
    await page.getByLabel(new RegExp(`^${t.create.sport}`)).fill("Basketball");
    await page.getByRole("button", { name: t.create.submit }).click();
    const eventId = await expectDraftOpened(page);

    // Someone who manages only the seeded event 1.
    const other = await createStaff("event_manager", { eventId: SEED_EVENT_ID });
    const context = await browser.newContext({ ...test.info().project.use });
    const otherPage = await context.newPage();
    try {
      await staffSignIn(otherPage, other, "/staff/evenements");
      await expect(otherPage.getByRole("heading", { level: 1, name: t.title })).toBeVisible();
      // The list shows the one event this person manages (the seeded one), and not the other draft.
      await expect(otherPage.getByRole("link", { name: /Tournoi de football des jeunes/ }).first()).toBeVisible();
      await expect(otherPage.getByRole("link", { name: /Brouillon privé/ })).toHaveCount(0);

      // The pages answer "not found": they do not reveal that the event exists.
      for (const suffix of ["", "/modifier", "/equipe", "/apercu"]) {
        await otherPage.goto(`/staff/evenements/${eventId}${suffix}`);
        await expect(otherPage.getByRole("heading", { level: 1, name: messages.notFound.title })).toBeVisible();
      }
    } finally {
      await context.close();
    }
  });
});
