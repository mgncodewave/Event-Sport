import { expect, test, type Page } from "@playwright/test";
import { deskCode } from "../src/features/payments/finance-rules";
import { formatFcfa } from "../src/lib/money";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";
import { expectNoLayoutProblems } from "./layout";
import { holdSeat, paymentsOf, receiptsOf, registrationStatusOf } from "./helpers/payments";
import { createAccount, signInByPhone } from "./helpers/participants";
import { adminClient, createStaff, ORGANIZATION_ID, staffSignIn } from "./helpers/staff";

/*
 * P07, the cash desk (S15) and the closing of the cash, end to end. A person reserved a seat "to pay at the desk"; an agent
 * opens the cash, finds the file by its printed code and collects (the amount is the file's, never typed); somebody
 * else, from Finance, counts the money and closes the cash. Receipts are read in the database as well as on screen.
 */

const desk = messages.payments.desk;
const cash = messages.payments.finance.cash;
const main = (page: Page) => page.locator("main:visible");

async function expectSound(page: Page) {
  await expectNoSeriousA11yViolations(page);
  await expectNoLayoutProblems(page);
}

test.describe("P07 guichet et clôture de caisse avec Supabase @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Full flows run once, on the phone profile");
    test.setTimeout(180_000);
  });

  test("an agent collects the cash by the file's code, a receipt is numbered, and another person closes the cash", async ({
    page,
  }) => {
    const file = await holdSeat({ cash: true, priceFcfa: 3000 });
    expect(await registrationStatusOf(file.registrationId)).toBe("reserved_cash");
    const amount = formatFcfa(3000);

    // The agent opens the cash: nothing can be collected before.
    // A door agent signs in like everybody, with an SMS code (no password, no second factor, D-043).
    const agent = await createAccount({ firstName: "Agent", lastName: "Guichet" });
    const grant = await adminClient()
      .from("members")
      .insert({
        organization_id: ORGANIZATION_ID,
        profile_id: agent.id,
        role: "door_agent",
        event_id: file.event.id,
        expires_at: new Date(Date.now() + 2 * 86_400_000).toISOString(),
      });
    expect(grant.error).toBeNull();
    await signInByPhone(page, agent);
    // Their account page leads to the desk; the desk is the only staff area open to them.
    await page.getByRole("link", { name: messages.profile.team.desk }).click();
    await expect(page).toHaveURL(new RegExp(`/staff/evenements/${file.event.id}/guichet$`));
    await page.goto(`/staff/evenements/${file.event.id}/paiements`);
    await expect(page).toHaveURL(/\/staff\/guichet$|\/guichet$/);
    await page.goto(`/staff/evenements/${file.event.id}/guichet`);
    await expect(page.getByRole("heading", { name: desk.session.closedTitle })).toBeVisible();
    await expectSound(page);
    await page.getByRole("button", { name: desk.session.open }).click();
    await expect(page.getByRole("heading", { name: desk.session.openedTitle })).toBeVisible({ timeout: 20_000 });

    // The code printed on the reservation finds the file; the amount comes from the file.
    await page.getByLabel(desk.search.label).fill(deskCode(file.registrationId));
    await page.getByRole("button", { name: desk.search.submit }).click();
    await expect(main(page)).toContainText(desk.result.code(deskCode(file.registrationId)));
    await expect(main(page)).toContainText(amount);
    await expectSound(page);
    await page.getByRole("button", { name: /^Encaisser/ }).click();
    const confirm = page.getByRole("dialog", { name: desk.confirm.title(amount) });
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: desk.confirm.yes }).click();
    await expect(main(page)).toContainText(desk.done.title, { timeout: 20_000 });
    await expect(main(page)).toContainText(desk.done.lead(1, amount));

    const [payment, ...others] = await paymentsOf(file.registrationId);
    expect(others).toHaveLength(0);
    expect(payment).toMatchObject({ status: "confirmed", mode: "cash", applied: true, amount_fcfa: 3000 });
    // No paper asked by this event: collecting completes the file (D-082).
    expect(await registrationStatusOf(file.registrationId)).toBe("validated");
    expect(await receiptsOf(file.registrationId)).toEqual([{ number: 1, amount_fcfa: 3000 }]);

    // The receipt can be opened and printed; the same file cannot be collected twice.
    await page.getByRole("link", { name: desk.done.receipt }).click();
    await expect(main(page)).toContainText(messages.payments.receipt.number(1));
    await page.goto(`/staff/evenements/${file.event.id}/guichet`);
    await page.getByLabel(desk.search.label).fill(deskCode(file.registrationId));
    await page.getByRole("button", { name: desk.search.submit }).click();
    await expect(main(page)).toContainText(desk.search.none);
    await expect(page.getByRole("button", { name: /^Encaisser/ })).toHaveCount(0);

    // Somebody else counts the money and closes the cash: the book says 3 000, the count says 3 000.
    await page.context().clearCookies();
    const finance = await createStaff("finance", { eventId: file.event.id });
    await staffSignIn(page, finance);
    await page.goto(`/staff/evenements/${file.event.id}/paiements?vue=caisses`);
    await expect(main(page)).toContainText(cash.open);
    await expect(main(page)).toContainText(amount);
    await expectSound(page);
    await page.getByRole("button", { name: new RegExp(`^${cash.close}`) }).click();
    const dialog = page.getByRole("dialog", { name: cash.dialogTitle });
    await dialog.getByLabel(cash.counted).fill("3000");
    await dialog.getByRole("button", { name: cash.submit }).click();
    await expect(dialog.getByRole("status")).toContainText("Caisse juste", { timeout: 20_000 });

    const { data: sessions, error } = await adminClient()
      .from("cash_sessions")
      .select("agent_id, closed_by, expected_fcfa, counted_fcfa, closed_at")
      .eq("event_id", file.event.id);
    expect(error).toBeNull();
    expect(sessions).toHaveLength(1);
    expect(sessions![0]).toMatchObject({
      agent_id: agent.id,
      closed_by: finance.id,
      expected_fcfa: 3000,
      counted_fcfa: 3000,
    });
    expect(sessions![0]!.closed_at).not.toBeNull();
  });
});
