import { gzipSync } from "node:zlib";
import { expect, test } from "@playwright/test";

/**
 * E5 guard: the JavaScript a visitor downloads on a public page. The target is 150 Ko gzip (scripts/perf/budgets.json);
 * the framework alone (React DOM + Next client) is about 113 Ko, so the ceiling here is the measured state of E5 plus a
 * small margin. It exists to catch a regression (a heavy library pulled into the shared layout), not to bless the gap.
 * Sizes are gzip level 9 of the decoded files, which is slightly pessimistic against real transfer sizes.
 */
const CEILING_KB = 175;
const PUBLIC_ROUTES = ["/", "/evenements", "/connexion"];

test.describe("E5 JavaScript budget", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== "android-360", "measured once, on the phone project");
  });

  for (const path of PUBLIC_ROUTES) {
    test(`${path} stays under ${CEILING_KB} Ko of JavaScript`, async ({ page }) => {
      const sizes = new Map<string, number>();
      page.on("response", async (response) => {
        const url = response.url();
        if (!/\.js(\?|$)/.test(url)) return;
        try {
          sizes.set(url, gzipSync(await response.body(), { level: 9 }).length);
        } catch {
          // a response closed by a navigation: not part of the page load
        }
      });
      await page.goto(path, { waitUntil: "networkidle" });
      const totalKb = [...sizes.values()].reduce((sum, size) => sum + size, 0) / 1024;
      expect(totalKb, `${path} loads ${totalKb.toFixed(1)} Ko of JavaScript`).toBeLessThanOrEqual(CEILING_KB);
    });
  }
});
