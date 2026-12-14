import { expect, test } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./a11y";
import { sql } from "./helpers/documents";
import { createAccount, signInByPhone } from "./helpers/participants";

/*
 * E1 with the real database: a notification written by the single entry point reaches the person's list once (a replay
 * adds nothing), the API gives the count to the bell, "mark all read" empties it, a switch on a category is stored, and
 * the critical categories cannot be switched off. No e-mail leaves: the outbox row is only queued.
 */
test.describe("E1 notifications avec Supabase @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Full flows run once, on the phone profile");
    test.setTimeout(120_000);
  });

  test("list, count, mark as read and settings", async ({ page }) => {
    const account = await createAccount({ withSelfParticipant: true });
    const notify = (key: string) =>
      sql(
        "select private.notify_profile($1::uuid, 'inapp.event.changed', $2, 'event', 'Événement modifié', 'Le lieu a changé.', '/inscriptions', null, null)",
        [account.id, key],
      );
    await notify("e2e:1");
    await notify("e2e:1"); // replay
    await notify("e2e:2");

    await signInByPhone(page, account);
    await page.goto("/notifications");
    await expect(page.getByRole("heading", { name: "Notifications", level: 1 })).toBeVisible();
    await expect(page.getByText("Événement modifié")).toHaveCount(2);
    await expectNoSeriousA11yViolations(page);

    const inbox = await page.request.get("/api/notifications");
    expect(inbox.ok()).toBe(true);
    expect(await inbox.json()).toMatchObject({ unread: 2, profileId: account.id });

    const marked = await page.request.post("/api/notifications", { data: {} });
    expect(marked.ok()).toBe(true);
    const after = await (await page.request.get("/api/notifications")).json();
    expect(after.unread).toBe(0);

    // Settings: an optional category is stored, a critical one is refused.
    const prefs = await page.request.put("/api/notifications/preferences", {
      data: { category: "event", inApp: true, email: false },
    });
    expect(prefs.ok()).toBe(true);
    expect(
      await sql(
        "select email from public.notification_channel_preferences where profile_id = $1 and category = 'event'",
        [account.id],
      ),
    ).toEqual([{ email: false }]);
    const critical = await page.request.put("/api/notifications/preferences", {
      data: { category: "payment", inApp: false, email: false },
    });
    expect(critical.status()).toBe(400);

    // With the e-mail switched off, nothing is queued for that category any more.
    await notify("e2e:3");
    expect(
      await sql(
        "select count(*)::int as n from public.notification_outbox where recipient_id = $1 and object_key = 'e2e:3'",
        [account.id],
      ),
    ).toEqual([{ n: 0 }]);
  });

  test("someone signed out has no notifications", async ({ request }) => {
    const response = await request.get("/api/notifications");
    expect(response.status()).toBe(401);
  });
});
