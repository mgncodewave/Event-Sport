import { mkdirSync, writeFileSync } from "node:fs";
import { test, type BrowserContext, type Page } from "@playwright/test";
import { createOpenEvent, createAccount, signInByPhone } from "./helpers/participants";
import { sql } from "./helpers/documents";
import { createStaff, staffSignIn } from "./helpers/staff";

/*
 * Performance baseline (phase E0): the same key pages, measured the same way each time, on the phone profile with the
 * "Slow 4G" network and a 4x slower CPU. It reads the local database only and changes no application code.
 * Run: E2E_SUPABASE=1 pnpm e2e e2e/perf-baseline.spec.ts --project android-360 (writes test-results/perf-baseline.json).
 */

interface Row {
  area: string;
  path: string;
  fcp: number;
  lcp: number;
  cls: number;
  jsKbTransfer: number;
  requests: number;
  sqlCalls: number;
}

const SLOW_4G = { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 };
const rows: Row[] = [];

async function throttle(context: BrowserContext, page: Page) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  // Every visit is a first visit: no HTTP cache (a warm cache would hide the weight of the page).
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await cdp.send("Network.emulateNetworkConditions", { offline: false, ...SLOW_4G });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  return cdp;
}

async function totalCalls(): Promise<number> {
  const result = await sql<{ n: string }>("select coalesce(sum(calls), 0)::text as n from pg_stat_statements");
  return Number(result[0]?.n ?? 0);
}

/** Median of three visits (the first one warms the server and is dropped from the median only if it is the largest). */
async function measure(context: BrowserContext, area: string, path: string) {
  const samples: Row[] = [];
  for (let run = 0; run < 3; run += 1) {
    const page = await context.newPage();
    const cdp = await throttle(context, page);
    let requests = 0;
    cdp.on("Network.loadingFinished", () => {
      requests += 1;
    });
    const scripts = new Set<string>();
    cdp.on("Network.responseReceived", (event) => {
      if (event.type === "Script") scripts.add(event.requestId);
    });
    const perScript = new Map<string, number>();
    cdp.on("Network.loadingFinished", (event) => {
      if (scripts.has(event.requestId)) perScript.set(event.requestId, event.encodedDataLength ?? 0);
    });
    await page.addInitScript(() => {
      const w = window as unknown as { __lcp: number; __cls: number };
      w.__lcp = 0;
      w.__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) w.__lcp = entry.startTime;
      }).observe({ type: "largest-contentful-paint", buffered: true });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
          if (!entry.hadRecentInput) w.__cls += entry.value;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });
    const before = await totalCalls();
    await page.goto(path, { waitUntil: "load" });
    await page.waitForTimeout(2500);
    const after = await totalCalls();
    const metrics = await page.evaluate(() => {
      const w = window as unknown as { __lcp: number; __cls: number };
      const fcp = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
      return { fcp, lcp: w.__lcp, cls: w.__cls };
    });
    samples.push({
      area,
      path,
      fcp: Math.round(metrics.fcp),
      lcp: Math.round(metrics.lcp),
      cls: Math.round(metrics.cls * 1000) / 1000,
      jsKbTransfer: Math.round([...perScript.values()].reduce((a, b) => a + b, 0) / 1024),
      requests,
      sqlCalls: after - before,
    });
    await page.close();
  }
  samples.sort((a, b) => a.lcp - b.lcp);
  rows.push(samples[1]);
}

test.describe("perf baseline @supabase @perf", () => {
  test.setTimeout(600_000);

  test("key pages", async ({ browser }, info) => {
    test.skip(info.project.name !== "android-360", "Measured on the phone profile only");
    const event = await createOpenEvent([{ label: "Seniors", ageMin: 18, ageMax: null, quota: 50, priceFcfa: 5000 }]);

    const publicContext = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true });
    for (const [area, path] of [
      ["Accueil", "/"],
      ["Liste des événements", "/evenements"],
      ["Fiche événement", `/evenements/${event.slug}`],
      ["Connexion participant", "/connexion"],
    ] as const) {
      await measure(publicContext, area, path);
    }
    await publicContext.close();

    // Participant, signed in with the mock SMS code (done before the throttle, outside the measure).
    const account = await createAccount({ withSelfParticipant: true });
    const participantContext = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true });
    const signin = await participantContext.newPage();
    await signInByPhone(signin, account);
    await signin.close();
    for (const [area, path] of [
      ["Tunnel d’inscription", `/evenements/${event.slug}/inscription`],
      ["Mes inscriptions", "/inscriptions"],
      ["Profil", "/profil"],
    ] as const) {
      await measure(participantContext, area, path);
    }
    await participantContext.close();

    // Organiser (event manager) and door screen.
    const staff = await createStaff("event_manager");
    const staffContext = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true });
    const staffPage = await staffContext.newPage();
    await staffSignIn(staffPage, staff);
    await staffPage.close();
    for (const [area, path] of [
      ["Espace du personnel", "/staff"],
      ["Tableau de bord événement", `/staff/evenements/${event.id}`],
      ["Participants", `/staff/evenements/${event.id}/participants`],
      ["Documents à vérifier", `/staff/evenements/${event.id}/documents`],
      ["Paiements", `/staff/evenements/${event.id}/paiements`],
      ["Accueil (scan)", `/staff/evenements/${event.id}/accueil`],
    ] as const) {
      await measure(staffContext, area, path);
    }
    await staffContext.close();

    mkdirSync("test-results", { recursive: true });
    writeFileSync("test-results/perf-baseline.json", JSON.stringify(rows, null, 2));
    console.info(JSON.stringify(rows));
  });
});
