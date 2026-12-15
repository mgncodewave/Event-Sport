import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { deposit, paidFile } from "../../e2e/helpers/documents";
import { signInByPhone } from "../../e2e/helpers/participants";
import { holdSeat, payerNumber } from "../../e2e/helpers/payments";
import { adminClient, createStaff, ORGANIZATION_ID, staffSignIn } from "../../e2e/helpers/staff";
import { messages } from "../../src/messages/fr";

/*
 * E0 baseline: every main screen at 390 px (phone) and 1280 px (desktop) into docs/design/avant/, and a cold load of each
 * on the phone with the cache off: compressed JavaScript, request count, and the requests the page made to Supabase (the
 * local Kong access log, server and browser together). Data is created on the LOCAL stack only (adminClient refuses any
 * other address). Sessions are written outside the repository (AUDIT_OUT) for the Lighthouse runs.
 */

const OUT = process.env.AUDIT_OUT ?? "audit-out";
// AUDIT_SHOTS=docs/design/apres replays the same screens after the E4 redesign.
const SHOTS = process.env.AUDIT_SHOTS ?? "docs/design/avant";
const KONG = "supabase_kong_event-sport";
const VIEWPORTS = [
  { label: "390", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { label: "1280", viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
] as const;

type Who = "anon" | "participant" | "staff";
interface Screen {
  name: string;
  path: string;
  who: Who;
}

function supabaseRequestsSince(since: string): number {
  const log = execFileSync("docker", ["logs", "--since", since, KONG], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return log.split("\n").filter((line) => line.includes("HTTP/1.1")).length;
}

async function coldMetrics(page: Page) {
  return page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    const js = res.filter((r) => r.initiatorType === "script" || r.name.endsWith(".js"));
    return {
      requests: res.length + 1,
      jsGzipKb: Math.round(js.reduce((s, r) => s + r.encodedBodySize, 0) / 102.4) / 10,
      jsFiles: js.length,
      htmlGzipKb: nav ? Math.round(nav.encodedBodySize / 102.4) / 10 : null,
      totalKb: Math.round((res.reduce((s, r) => s + r.transferSize, 0) + (nav?.transferSize ?? 0)) / 102.4) / 10,
      ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : null,
    };
  });
}

async function newContext(browser: Browser, vp: (typeof VIEWPORTS)[number], state?: string): Promise<BrowserContext> {
  return browser.newContext({
    ...test.info().project.use,
    viewport: vp.viewport,
    isMobile: vp.isMobile,
    hasTouch: vp.hasTouch,
    storageState: state,
  });
}

test("E0 screens and cold loads", async ({ browser }) => {
  mkdirSync(SHOTS, { recursive: true });
  mkdirSync(OUT, { recursive: true });

  // ---- data: one event with an identity paper, a paid file with its paper deposited, a seat held and paid by the mock.
  const file = await paidFile([{ type: "identity" }]);
  const held = await holdSeat({ event: file.event });
  const eventId = file.event.id;

  // ---- sessions
  const setup = await newContext(browser, VIEWPORTS[0]);
  const p = await setup.newPage();
  await signInByPhone(p, file.account);
  await deposit(p, file.registrationId, "identity");
  await setup.storageState({ path: join(OUT, "participant.json") });

  // The held seat paid through S07 with the mock (ending 01 = success), for a receipt and an "awaiting payment" capture first.
  const payer = await newContext(browser, VIEWPORTS[0]);
  const pp = await payer.newPage();
  await signInByPhone(pp, held.account);
  await payer.storageState({ path: join(OUT, "payer-before.json") });

  const staff = await createStaff("event_manager", { eventId });
  const admin = adminClient();
  for (const role of ["finance", "document_verifier"] as const) {
    const r = await admin.from("members").insert({
      organization_id: ORGANIZATION_ID,
      profile_id: staff.id,
      role,
      event_id: eventId,
      expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(),
    });
    expect(r.error).toBeNull();
  }
  const pa = await admin
    .from("members")
    .insert({ organization_id: ORGANIZATION_ID, profile_id: staff.id, role: "platform_admin" });
  expect(pa.error).toBeNull();
  const s = await browser.newContext({ ...test.info().project.use });
  await staffSignIn(await s.newPage(), staff);
  await s.storageState({ path: join(OUT, "staff.json") });
  await s.close();

  const screens: Screen[] = [
    { name: "s01-accueil", path: "/", who: "anon" },
    { name: "s02-liste-evenements", path: "/evenements", who: "anon" },
    { name: "s03-fiche-evenement", path: `/evenements/${file.event.slug}`, who: "anon" },
    { name: "s04-connexion", path: "/connexion", who: "anon" },
    { name: "messages-officiels", path: "/messages-officiels", who: "anon" },
    { name: "s06-inscription-debut", path: `/evenements/${file.event.slug}/inscription`, who: "participant" },
    { name: "s10-mes-inscriptions", path: "/inscriptions", who: "participant" },
    { name: "s06-dossier", path: `/inscriptions/${file.registrationId}`, who: "participant" },
    { name: "s11-documents", path: `/inscriptions/${file.registrationId}/documents`, who: "participant" },
    { name: "s09-billet", path: `/inscriptions/${file.registrationId}/billet`, who: "participant" },
    { name: "s05-profil", path: "/profil", who: "participant" },
    { name: "s16-tableau-de-bord", path: "/staff", who: "staff" },
    { name: "staff-evenements", path: "/staff/evenements", who: "staff" },
    { name: "staff-fiche-evenement", path: `/staff/evenements/${eventId}`, who: "staff" },
    { name: "s20-modifier-evenement", path: `/staff/evenements/${eventId}/modifier`, who: "staff" },
    { name: "s17-participants", path: `/staff/evenements/${eventId}/participants`, who: "staff" },
    { name: "s13-file-documents", path: `/staff/evenements/${eventId}/documents`, who: "staff" },
    {
      name: "s14-dossier-verification",
      path: `/staff/evenements/${eventId}/documents/${file.registrationId}`,
      who: "staff",
    },
    { name: "staff-paiements", path: `/staff/evenements/${eventId}/paiements`, who: "staff" },
    { name: "s15-guichet", path: `/staff/evenements/${eventId}/guichet`, who: "staff" },
    { name: "staff-equipe", path: `/staff/evenements/${eventId}/equipe`, who: "staff" },
    { name: "staff-risques", path: `/staff/evenements/${eventId}/risques`, who: "staff" },
    { name: "staff-accueil-gestion", path: `/staff/evenements/${eventId}/accueil`, who: "staff" },
    { name: "staff-administration", path: "/staff/administration", who: "staff" },
    { name: "s21-accueil-scan", path: `/accueil/${eventId}`, who: "anon" },
  ];
  const stateOf: Record<Who, string | undefined> = {
    anon: undefined,
    participant: join(OUT, "participant.json"),
    staff: join(OUT, "staff.json"),
  };

  // ---- S07/S08: the payment screens before the payment, then pay and capture the receipt.
  for (const vp of VIEWPORTS) {
    const c = await newContext(browser, vp, join(OUT, "payer-before.json"));
    const page = await c.newPage();
    await page.goto(`/inscriptions/${held.registrationId}`);
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: join(SHOTS, `s07-paiement-${vp.label}.png`), fullPage: true });
    await c.close();
  }
  const t = messages.payments;
  await pp.goto(`/inscriptions/${held.registrationId}`);
  await pp.getByRole("radio", { name: t.panel.airtel }).check();
  await pp.getByLabel(t.panel.phone).fill(payerNumber("01"));
  await pp.getByRole("button", { name: /^(Payer|Réessayer)/ }).click();
  await expect(pp.getByRole("heading", { name: t.waiting.title })).toBeVisible({ timeout: 20_000 });
  await pp.screenshot({ path: join(SHOTS, "s08-attente-paiement-390.png"), fullPage: true });
  await expect(pp.getByRole("link", { name: t.confirmed.receipt })).toBeVisible({ timeout: 40_000 });
  await payer.storageState({ path: join(OUT, "payer.json") });
  await payer.close();
  await setup.close();
  screens.push({ name: "s10-recu", path: `/inscriptions/${held.registrationId}/recu`, who: "participant" });
  stateOf.participant = join(OUT, "participant.json");
  const payerState = join(OUT, "payer.json");

  // ---- screenshots at both widths
  for (const vp of VIEWPORTS) {
    const contexts = new Map<string, BrowserContext>();
    for (const screen of screens) {
      const state = screen.name === "s10-recu" ? payerState : stateOf[screen.who];
      const key = state ?? "anon";
      if (!contexts.has(key)) contexts.set(key, await newContext(browser, vp, state));
      const page = await contexts.get(key)!.newPage();
      await page.goto(screen.path);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: join(SHOTS, `${screen.name}-${vp.label}.png`), fullPage: true });
      await page.close();
    }
    for (const c of contexts.values()) await c.close();
  }

  // PNG full pages weigh ~25 MB in all: kept in the repository as WebP (a few MB), readable enough for a design review.
  for (const name of readdirSync(SHOTS).filter((f) => f.endsWith(".png"))) {
    await sharp(join(SHOTS, name))
      .resize({ height: 16_000, fit: "inside", withoutEnlargement: true }) // WebP stops at 16 383 px
      .webp({ quality: 70 })
      .toFile(join(SHOTS, name.replace(/\.png$/, ".webp")));
    rmSync(join(SHOTS, name));
  }

  // ---- cold load on the phone, cache off, one page at a time (the Kong log has one-second resolution: pauses around)
  const rows: Record<string, unknown>[] = [];
  for (const screen of screens) {
    const state = screen.name === "s10-recu" ? payerState : stateOf[screen.who];
    const c = await newContext(browser, VIEWPORTS[0], state);
    const page = await c.newPage();
    const cdp = await c.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await page.waitForTimeout(1100);
    const since = new Date().toISOString();
    await page.goto(screen.path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(1100);
    rows.push({
      name: screen.name,
      path: screen.path.replace(/[0-9a-f-]{36}/g, ":id"),
      who: screen.who,
      ...(await coldMetrics(page)),
      supabase: supabaseRequestsSince(since),
    });
    await c.close();
  }
  writeFileSync(join(OUT, "cold-loads.json"), JSON.stringify(rows, null, 2));
  writeFileSync(
    join(OUT, "urls.json"),
    JSON.stringify(
      {
        accueil: { path: "/", state: null },
        liste: { path: "/evenements", state: null },
        fiche: { path: `/evenements/${file.event.slug}`, state: null },
        inscription: { path: `/evenements/${file.event.slug}/inscription`, state: "participant.json" },
        tableauDeBord: { path: "/staff", state: "staff.json" },
        accueilScan: { path: `/accueil/${eventId}`, state: null },
      },
      null,
      2,
    ),
  );
});
