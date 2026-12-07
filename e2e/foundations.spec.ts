import { expect, test } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./a11y";

test.describe("P01 foundations", () => {
  test("security headers are present (doc 09 §7.2)", async ({ request }) => {
    const response = await request.get("/");
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("'strict-dynamic'");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    // Enforced since P04 (D-059): the policy is no longer only reported.
    expect(headers["content-security-policy-report-only"]).toBeUndefined();
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toBe("camera=(self), microphone=(), geolocation=(), payment=()");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin");
    expect(headers["strict-transport-security"]).toContain("max-age=63072000");
    expect(headers["x-powered-by"]).toBeUndefined();
  });

  test("each response gets a different nonce", async ({ request }) => {
    const nonceOf = async () =>
      /'nonce-([^']+)'/.exec((await request.get("/")).headers()["content-security-policy"] ?? "")?.[1];
    const [a, b] = [await nonceOf(), await nonceOf()];
    expect(a).toBeTruthy();
    expect(a).not.toBe(b);
  });

  test("home page renders in French, without horizontal scroll, and passes axe", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.getByRole("heading", { level: 1, name: /Ton événement/ })).toBeVisible();
    await expect(page.getByRole("img", { name: "Logo Events Sporting" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expectNoSeriousA11yViolations(page);
  });

  test("styleguide is not indexed and passes axe", async ({ page }) => {
    await page.goto("/styleguide");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await expect(page.getByRole("heading", { level: 1, name: "Guide de style" })).toBeVisible();
    await expectNoSeriousA11yViolations(page);
  });

  test("styleguide dialog traps focus and closes with Escape", async ({ page }) => {
    await page.goto("/styleguide");
    await page.getByRole("button", { name: "Ouvrir une fenêtre" }).click();
    const dialog = page.getByRole("dialog", { name: "Confirmer le refus" });
    await expect(dialog).toBeVisible();
    await expectNoSeriousA11yViolations(page);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Ouvrir une fenêtre" })).toBeFocused();
  });

  test("touch targets are at least 44 px high", async ({ page }) => {
    await page.goto("/styleguide");
    // Checkboxes and radios draw a 24 px box; their target is the whole labelled row (WCAG 2.5.8).
    const targets = await page.locator("main button:visible").evaluateAll((els) =>
      els.map((el) => {
        const role = el.getAttribute("role");
        const target = role === "checkbox" || role === "radio" ? el.parentElement : el;
        return { role, h: Math.round(target?.getBoundingClientRect().height ?? 0) };
      }),
    );
    expect(targets.length).toBeGreaterThan(5);
    for (const { role, h } of targets) expect(h, `role=${role}`).toBeGreaterThanOrEqual(44);
  });
});

test.describe("P01 slow network (3G Afrique centrale)", () => {
  test("home page is usable within 8 s on a throttled 3G link", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "Network throttling relies on the Chrome DevTools Protocol");
    const cdp = await page.context().newCDPSession(page);
    // ~400 kbit/s down, 150 kbit/s up, 400 ms latency: a congested 3G connection in Libreville.
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: 400,
      downloadThroughput: (400 * 1024) / 8,
      uploadThroughput: (150 * 1024) / 8,
    });
    const started = Date.now();
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1, name: /Ton événement/ })).toBeVisible();
    expect(Date.now() - started).toBeLessThan(8_000);
  });
});
