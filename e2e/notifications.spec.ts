import { expect, test } from "@playwright/test";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";
import { sql } from "./helpers/documents";
import { signInByPhone } from "./helpers/participants";
import { holdSeat } from "./helpers/payments";

/*
 * Lot E1: an action in the application raises an in-app notification, the bell counts it, the panel shows it and
 * "mark all as read" brings the count back to zero. A second notification arrives while the page is open (Realtime,
 * or the 60 s polling if the channel is down).
 */

const t = messages.notifications;
const bell = (page: import("@playwright/test").Page) => page.getByTestId("notification-bell").first();

test("a held seat shows in the bell, then is marked as read @supabase", async ({ page }) => {
  const held = await holdSeat();
  await signInByPhone(page, held.account);
  await page.goto("/inscriptions");

  // The held seat, and the security notice of the sign-in that just happened.
  await expect(bell(page)).toHaveAttribute("aria-label", `${t.bell}, ${t.unread(2)}`);
  await bell(page).click();
  const panel = page.getByRole("dialog", { name: t.panelTitle });
  await expect(panel.getByText(t.kinds["seat.reserved"]!)).toBeVisible();
  await expect(panel.getByText(t.kinds["security.login"]!)).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await panel.getByRole("button", { name: t.markAll }).click();
  await expect(bell(page)).toHaveAttribute("aria-label", `${t.bell}, ${t.unread(0)}`);
  const unread = await sql<{ n: number }>(
    "select count(*)::int as n from public.notifications where profile_id = $1 and read_at is null",
    [held.account.id],
  );
  expect(unread[0]!.n).toBe(0);

  // A new fact while the page is open: the count goes up without a reload.
  await page.keyboard.press("Escape");
  await sql("select private.notify($1, 'registration.received', $2, '{}'::jsonb, false)", [
    held.account.id,
    `e2e:${held.registrationId}`,
  ]);
  await expect(bell(page)).toHaveAttribute("aria-label", `${t.bell}, ${t.unread(1)}`, { timeout: 70_000 });
});

test("the notifications page and the preferences are reachable and accessible @supabase", async ({ page }) => {
  const held = await holdSeat();
  await signInByPhone(page, held.account);
  await page.goto("/notifications");
  await expect(page.getByRole("heading", { level: 1, name: t.page.title })).toBeVisible();
  await expect(page.getByText(t.kinds["seat.reserved"]!)).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await page.goto("/notifications/preferences");
  const reminders = page.getByRole("group", { name: t.preferences.categories.reminder.label });
  await reminders.getByRole("checkbox", { name: t.preferences.email }).click();
  await page.getByRole("button", { name: t.preferences.save }).click();
  await expect(page.getByText(t.preferences.saved)).toBeVisible();
  const stored = await sql<{ email: boolean }>(
    "select email from public.notification_channel_preferences where profile_id = $1 and category = 'reminder'",
    [held.account.id],
  );
  expect(stored[0]?.email).toBe(false);
  await expect(
    page
      .getByRole("group", { name: t.preferences.categories.payment.label })
      .getByRole("checkbox", { name: t.preferences.email }),
  ).toBeDisabled();
  await expectNoSeriousA11yViolations(page);
});
