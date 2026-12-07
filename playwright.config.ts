import { defineConfig, devices } from "@playwright/test";
import { E2E_CRON_SECRET, E2E_WEBHOOK_SECRET } from "./e2e/helpers/secrets";

const PORT = Number(process.env.E2E_PORT ?? 3100);
const HOST = process.env.E2E_HOST ?? "127.0.0.1";
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;
/** With a real local Supabase (CI job "e2e-supabase"), its keys come from `supabase status`; otherwise fake values. */
const env = (name: string, fake: string) => process.env[name] ?? fake;

/**
 * E2E runs against a production build (`next start`), on an emulated entry-level Android phone
 * (360 px wide) and a desktop. Environment values below are FAKE and only satisfy validation.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  // Tests tagged @supabase need the real local stack; they run in the "e2e-supabase" CI job only.
  grepInvert: process.env.E2E_SUPABASE ? undefined : /@supabase/,
  use: {
    baseURL,
    trace: "off",
    locale: "fr-FR",
    timezoneId: "Africa/Libreville",
    // Animations (scroll reveal, page transitions) are off: a half-faded element would fool the contrast checks.
    reducedMotion: "reduce",
  },
  projects: [
    {
      name: "android-360",
      use: { ...devices["Galaxy S9+"], viewport: { width: 360, height: 740 } },
    },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `pnpm exec next start -p ${PORT} -H ${HOST}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
        env: {
          APP_ENV: "test",
          // Same policy as production: a script or style the policy blocks fails the e2e run (see e2e/public.spec.ts).
          CSP_MODE: "enforce",
          NEXT_PUBLIC_APP_URL: baseURL,
          NEXT_PUBLIC_SUPABASE_URL: env("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321"),
          NEXT_PUBLIC_SUPABASE_ANON_KEY: env("NEXT_PUBLIC_SUPABASE_ANON_KEY", "fake-anon-key-for-e2e-only-000000"),
          SUPABASE_SERVICE_ROLE_KEY: env("SUPABASE_SERVICE_ROLE_KEY", "fake-service-role-key-for-e2e-only-0"),
          PAYMENT_PROVIDER: "mock",
          SMS_PROVIDER: "mock",
          EMAIL_PROVIDER: "mock",
          CRON_SECRET: E2E_CRON_SECRET,
          RATE_LIMIT_PEPPER: "fake-pepper-for-e2e-only-00000000000",
          SEND_SMS_HOOK_SECRET: "v1,whsec_ZmFrZS1zZWNyZXQtZm9yLWxvY2FsLWRldi1vbmx5",
          SESSION_ACTIVITY_SECRET: "fake-activity-secret-for-e2e-only-00",
          DOCUMENT_LINK_SECRET: "fake-document-link-secret-for-e2e-only-0",
          PAYMENT_WEBHOOK_SECRET: E2E_WEBHOOK_SECRET,
        },
      },
});
