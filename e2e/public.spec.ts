import { expect, test, type Page } from "@playwright/test";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";

const t = messages.home;

/** Collects what the browser refuses under the Content Security Policy (enforced, SEC-08) while a page loads. */
async function watchCsp(page: Page): Promise<string[]> {
  const blocked: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Refused to (load|execute|apply|connect)/i.test(message.text())) {
      blocked.push(message.text().slice(0, 200));
    }
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      console.error(`Content Security Policy: ${event.violatedDirective} blocked ${event.blockedURI}`);
    });
  });
  return blocked;
}

test.describe("P04 vitrine publique (without backend)", () => {
  test("home page: one call to action, official contact in the footer, legal links", async ({ page }) => {
    const blocked = await watchCsp(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: /Ton événement/ })).toBeVisible();
    // One single main call to action, leading to the events list: in the hero on a large screen, in the bottom
    // action bar on a phone (never both at once).
    const cta = page.getByRole("link", { name: t.cta, exact: true });
    await expect(cta).toHaveCount(1);
    await expect(cta).toHaveAttribute("href", "/evenements");
    // Official contact and legal pages, on every page (footer).
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByRole("link", { name: /\+241/ })).toHaveAttribute("href", /^tel:\+241/);
    await expect(footer.getByRole("link", { name: /@/ })).toHaveAttribute("href", /^mailto:/);
    await expect(footer.getByRole("link", { name: messages.footer.legalNotice })).toHaveAttribute(
      "href",
      "/mentions-legales",
    );
    await expect(footer.getByRole("link", { name: messages.footer.privacy })).toHaveAttribute(
      "href",
      "/confidentialite",
    );
    expect(blocked).toEqual([]);
  });

  test("the pages load and hydrate without any Content Security Policy violation", async ({ page }) => {
    const blocked = await watchCsp(page);
    for (const path of ["/", "/evenements", "/aide", "/mentions-legales", "/confidentialite"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
    }
    expect(blocked).toEqual([]);
  });

  test("public pages pass axe (WCAG 2.1 AA)", async ({ page }) => {
    for (const path of ["/", "/evenements", "/aide", "/mentions-legales", "/confidentialite"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expectNoSeriousA11yViolations(page);
    }
  });

  test("the events list is usable: filters are a GET form that keeps the URL shareable", async ({ page }) => {
    await page.goto("/evenements");
    await expect(page.getByRole("heading", { level: 1, name: messages.catalog.title })).toBeVisible();
    await page.getByLabel(messages.catalog.filters.search).fill("tournoi");
    await page.getByRole("button", { name: messages.catalog.filters.apply }).click();
    await expect(page).toHaveURL(/\/evenements\?(.*&)?q=tournoi/);
    await expect(page.getByLabel(messages.catalog.filters.search)).toHaveValue("tournoi");
  });

  test("the legal pages are marked as provisional and carry the official contact", async ({ page }) => {
    for (const path of ["/mentions-legales", "/confidentialite"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText(/à relire par un juriste/i)).toBeVisible();
    }
  });

  test("the short link of an event is a real 307 redirect, a malformed one is a 404", async ({ request }) => {
    const redirect = await request.get("/e/tournoi-des-jeunes", { maxRedirects: 0 });
    expect(redirect.status()).toBe(307);
    expect(redirect.headers()["location"]).toMatch(/\/evenements\/tournoi-des-jeunes$/);
    expect((await request.get("/e/Mauvais_Lien", { maxRedirects: 0 })).status()).toBe(404);
  });

  test("a slug that cannot exist shows the not-found page and is never indexed", async ({ page }) => {
    await page.goto("/evenements/Mauvais_Slug");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(messages.notFound.title);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  });

  test("robots.txt keeps the staff area and the API out, and points to the sitemap", async ({ request }) => {
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toContain("Disallow: /staff");
    expect(robots).toContain("Disallow: /api");
    expect(robots).toMatch(/Sitemap: .*\/sitemap\.xml/);
    expect((await request.get("/sitemap.xml")).status()).toBe(200);
  });
});

test.describe("P04 vitrine avec Supabase @supabase", () => {
  const SEED_SLUG = "exemple-tournoi-jeunes";

  test("an event page tells everything and carries the tags of a link preview", async ({ page, request }) => {
    const blocked = await watchCsp(page);
    await page.goto(`/evenements/${SEED_SLUG}`);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Tournoi de football des jeunes");
    await expect(page.getByRole("heading", { name: messages.event.categoriesTitle })).toBeVisible();
    await expect(page.getByText(/places? restantes?/).first()).toBeVisible();
    await expect(page.getByRole("link", { name: messages.event.cta.register })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    expect(blocked).toEqual([]);

    // Link preview tags, as a crawler that does not run scripts reads them.
    const html = await (
      await request.get(`/evenements/${SEED_SLUG}`, { headers: { "user-agent": "WhatsApp/2.23" } })
    ).text();
    for (const tag of ["og:title", "og:description", "og:image", "og:url", "twitter:card", "twitter:image"]) {
      expect(html, tag).toMatch(new RegExp(`<meta (property|name)="${tag}"`));
    }
    expect(html).toMatch(/<link rel="canonical" href="[^"]+\/evenements\/exemple-tournoi-jeunes"/);
    const image = /property="og:image" content="([^"]+)"/.exec(html)?.[1];
    expect(image).toBeTruthy();
    const picture = await request.get(new URL(image!).pathname + new URL(image!).search);
    expect(picture.status()).toBe(200);
    expect(picture.headers()["content-type"]).toContain("image/png");
  });

  test("an unknown but well-formed event shows the not-found page and is never indexed", async ({ page }) => {
    await page.goto("/evenements/cet-evenement-nexiste-pas");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(messages.notFound.title);
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  });

  test("the home page counts what the database holds and lists the next events", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("link", { name: /Tournoi de football des jeunes/ }).first()).toBeVisible();
    await page
      .getByRole("link", { name: /Tournoi de football des jeunes/ })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`/evenements/${SEED_SLUG}$`));
  });

  test("a draft or unknown event is not reachable by the public", async ({ page }) => {
    await page.goto("/evenements/inconnu-brouillon");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(messages.notFound.title);
  });
});
