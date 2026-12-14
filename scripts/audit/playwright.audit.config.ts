import { defineConfig } from "@playwright/test";
import base from "../../playwright.config";

/*
 * E0 audit only (never part of `pnpm e2e`): screenshots of every main screen and a cold-load weight per route, against
 * a production build and the LOCAL Supabase stack. Run: see docs/PERF_BASELINE.md, "Rejouer la mesure".
 */
export default defineConfig({
  ...base,
  testDir: ".",
  testMatch: /.*\.audit\.ts$/,
  grepInvert: undefined,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 15 * 60_000,
  projects: [{ name: "audit", use: { ...base.use, channel: process.env.AUDIT_CHANNEL || undefined } }],
});
