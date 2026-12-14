import { mkdirSync } from "node:fs";
import { test, type BrowserContext } from "@playwright/test";
import { createAccount, createOpenEvent, signInByPhone } from "./helpers/participants";
import { createStaff, staffSignIn } from "./helpers/staff";

/*
 * Screenshots of the main screens at 390 px and 1280 px (phase E0 "before" set, reused in E4 for the "after" set).
 * Run: E2E_SUPABASE=1 DESIGN_ONLY=desktop (optional) DESIGN_DIR=docs/design/avant pnpm e2e e2e/design-capture.spec.ts --project desktop
 */

const OUT = process.env.DESIGN_DIR ?? "docs/design/apres";
const SIZES = [
  { name: "mobile", width: 390, height: 844, isMobile: true },
  { name: "desktop", width: 1280, height: 800, isMobile: false },
] as const;

async function shoot(context: BrowserContext, size: string, name: string, path: string) {
  const page = await context.newPage();
  await page.goto(path, { waitUntil: "load" });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${OUT}/${size}/${name}.jpg`, fullPage: true, type: "jpeg", quality: 70 });
  await page.close();
}

test("capture the main screens @supabase @design", async ({ browser }, info) => {
  test.skip(info.project.name !== "desktop", "One run drives both viewports itself");
  test.setTimeout(600_000);
  const event = await createOpenEvent([{ label: "Seniors", ageMin: 18, ageMax: null, quota: 50, priceFcfa: 5000 }]);
  const account = await createAccount({ withSelfParticipant: true });
  const staff = await createStaff("platform_admin");
  for (const size of SIZES.filter((s) => !process.env.DESIGN_ONLY || s.name === process.env.DESIGN_ONLY)) {
    mkdirSync(`${OUT}/${size.name}`, { recursive: true });
    const options = {
      viewport: { width: size.width, height: size.height },
      isMobile: size.isMobile,
      reducedMotion: "reduce" as const,
      locale: "fr-FR",
    };

    const anonymous = await browser.newContext(options);
    for (const [name, path] of [
      ["01-accueil", "/"],
      ["02-liste-evenements", "/evenements"],
      ["03-fiche-evenement", `/evenements/${event.slug}`],
      ["04-connexion-participant", "/connexion"],
      ["05-connexion-personnel", "/staff/connexion"],
      ["06-confidentialite", "/confidentialite"],
    ] as const) {
      await shoot(anonymous, size.name, name, path);
    }
    await anonymous.close();

    const participant = await browser.newContext(options);
    const signin = await participant.newPage();
    await signInByPhone(signin, account);
    await signin.close();
    for (const [name, path] of [
      ["10-tunnel-inscription", `/evenements/${event.slug}/inscription`],
      ["11-mes-inscriptions", "/inscriptions"],
      ["12-profil", "/profil"],
    ] as const) {
      await shoot(participant, size.name, name, path);
    }
    await participant.close();

    const organiser = await browser.newContext(options);
    const staffPage = await organiser.newPage();
    await staffSignIn(staffPage, staff);
    await staffPage.close();
    for (const [name, path] of [
      ["20-espace-personnel", "/staff"],
      ["21-liste-evenements-staff", "/staff/evenements"],
      ["22-tableau-de-bord-evenement", `/staff/evenements/${event.id}`],
      ["23-participants", `/staff/evenements/${event.id}/participants`],
      ["24-documents-a-verifier", `/staff/evenements/${event.id}/documents`],
      ["25-paiements", `/staff/evenements/${event.id}/paiements`],
      ["26-accueil-scan", `/staff/evenements/${event.id}/accueil`],
      ["27-guichet", `/staff/evenements/${event.id}/guichet`],
      ["28-equipe", `/staff/evenements/${event.id}/equipe`],
      ["29-administration", "/staff/administration"],
    ] as const) {
      await shoot(organiser, size.name, name, path);
    }
    await organiser.close();
  }
});
