/**
 * The two secrets the e2e server is started with (playwright.config.ts) and the tests need to speak to it the way a
 * scheduler and an aggregator do. FAKE values, used by the e2e run only: no other environment knows them.
 */
export const E2E_CRON_SECRET = "fake-cron-secret-for-e2e-only-0000000";
export const E2E_WEBHOOK_SECRET = "fake-payment-webhook-secret-for-e2e-only";
