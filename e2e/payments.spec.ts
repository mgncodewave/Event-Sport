import { expect, test, type Page } from "@playwright/test";
import { formatFcfa } from "../src/lib/money";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";
import { expectNoLayoutProblems } from "./layout";
import { createOpenEvent, signInByPhone } from "./helpers/participants";
import {
  holdSeat,
  insertAgedPayment,
  payerNumber,
  paymentsOf,
  postNotification,
  receiptsOf,
  refundsOf,
  registrationStatusOf,
  rejectionsSince,
  runReconciliation,
  setHold,
  successNotification,
  webhookEventsOf,
  type HeldFile,
} from "./helpers/payments";
import { adminClient, createStaff, ORGANIZATION_ID, staffSignIn } from "./helpers/staff";

/*
 * P07, the eight cases of the mock provider (and two more), end to end: the participant's screens, the application's own
 * routes and the real database. What cannot be waited for (the 15 minutes) is set up with the service key and then
 * driven by the application itself: the reconciliation round and the public notification route are called from outside,
 * as a scheduler and an aggregator would. Every assertion about money reads the database, not the screen.
 */

const t = messages.payments;
const finance = t.finance;
const main = (page: Page) => page.locator("main:visible");

async function expectSound(page: Page) {
  await expectNoSeriousA11yViolations(page);
  await expectNoLayoutProblems(page);
}

/** The participant signs in and opens the file of the seat held for them: the payment choice is on it. */
async function openFile(page: Page, file: HeldFile) {
  await signInByPhone(page, file.account);
  await page.goto(`/inscriptions/${file.registrationId}`);
  await expect(page.getByRole("heading", { name: t.panel.title })).toBeVisible();
}

/** S07 as a person does it: operator, number, one button. */
async function pay(page: Page, number: string) {
  await page.getByRole("radio", { name: t.panel.airtel }).check();
  await page.getByLabel(t.panel.phone).fill(number);
  await page.getByRole("button", { name: /^(Payer|Réessayer)/ }).click();
}

const waitingHeading = (page: Page) => page.getByRole("heading", { name: t.waiting.title });
/** The way to the receipt: on the panel for a moment, then on the file's own card, once the file has moved on. */
const receiptLink = (page: Page) => page.getByRole("link", { name: t.confirmed.receipt });

/**
 * Where a file ends once paid when its event asks for no paper (D-082): the payment completes it. With papers still to
 * come it would stay `paid`, and `documents_review` once they are deposited (tested in the database, 0016).
 */
const COMPLETED = "validated";

/** A Finance account of the event, signed in on this page (the participant's session is dropped first). */
async function signInAsFinance(page: Page, eventId: string) {
  await page.context().clearCookies();
  const account = await createStaff("finance", { eventId });
  await staffSignIn(page, account);
  return account;
}

test.describe("P07 paiement simulé avec Supabase @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Full flows run once, on the phone profile");
    test.setTimeout(180_000);
  });

  test("01 success: the request is sent, the notification confirms it, the file is paid and the receipt is numbered", async ({
    page,
  }) => {
    const file = await holdSeat({ priceFcfa: 5000 });
    await openFile(page, file);
    await expectSound(page);

    const number = payerNumber("01");
    await pay(page, number);
    await expect(waitingHeading(page)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("timer", { name: t.waiting.timer })).toContainText(/1[45]:\d\d/);
    await expectSound(page);
    await expect(receiptLink(page)).toBeVisible({ timeout: 40_000 });

    const [payment, ...others] = await paymentsOf(file.registrationId);
    expect(others).toHaveLength(0);
    expect(payment).toMatchObject({
      status: "confirmed",
      mode: "mobile_money",
      applied: true,
      late: false,
      amount_fcfa: 5000,
      received_amount_fcfa: null,
    });
    // Data minimisation: the number that paid is never kept, only its masked form.
    expect(JSON.stringify(payment)).not.toContain(number);
    expect(await registrationStatusOf(file.registrationId)).toBe(COMPLETED);
    expect(await receiptsOf(file.registrationId)).toEqual([{ number: 1, amount_fcfa: 5000 }]);

    // The receipt is on the file's own page, with the event's own number.
    await page.goto(`/inscriptions/${file.registrationId}/recu`);
    await expect(main(page)).toContainText(t.receipt.number(1));
    await expect(main(page)).toContainText(formatFcfa(5000));

    // A platform admin who manages the event reads the payment one by one, without any Finance action.
    await page.context().clearCookies();
    const boss = await createStaff("event_manager", { eventId: file.event.id });
    const grant = await adminClient()
      .from("members")
      .insert({ organization_id: ORGANIZATION_ID, profile_id: boss.id, role: "platform_admin" });
    expect(grant.error).toBeNull();
    await staffSignIn(page, boss, `/staff/evenements/${file.event.id}/paiements`);
    await expect(main(page)).toContainText(payment.unique_reference);
    await expect(page.getByRole("link", { name: t.finance.views["a-verifier"] })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: `${t.finance.refunds.askAction} : ${payment.unique_reference}` }),
    ).toHaveCount(0);
    await expectSound(page);
  });

  test("02 declined: the file keeps its seat, and a second try with another number pays it", async ({ page }) => {
    const file = await holdSeat();
    await openFile(page, file);

    await pay(page, payerNumber("02"));
    await expect(page.getByText(t.failed.title)).toBeVisible({ timeout: 40_000 });
    await expectSound(page);
    expect((await paymentsOf(file.registrationId)).map((p) => p.status)).toEqual(["failed"]);
    expect(await registrationStatusOf(file.registrationId)).toBe("pending_payment");
    expect(await receiptsOf(file.registrationId)).toHaveLength(0);

    await pay(page, payerNumber("01"));
    await expect(receiptLink(page)).toBeVisible({ timeout: 40_000 });
    expect((await paymentsOf(file.registrationId)).map((p) => p.status)).toEqual(["failed", "confirmed"]);
    expect(await registrationStatusOf(file.registrationId)).toBe(COMPLETED);
    expect(await receiptsOf(file.registrationId)).toHaveLength(1);
  });

  test("03 expiry: nobody answers, the round of the job closes the payment, and the person can pay again", async ({
    page,
    request,
  }) => {
    const file = await holdSeat();
    // The request went out 16 minutes ago and nothing came back (the seat is still held: the hold started later).
    await insertAgedPayment({ file, ending: "03", minutesAgo: 16 });
    await openFile(page, file);
    // Even before the job has run, the screen says what the clock says: time is up.
    await expect(page.getByText(t.expired.title)).toBeVisible();

    const report = await runReconciliation(request);
    expect(report.expired).toBeGreaterThanOrEqual(1);
    const [aged] = await paymentsOf(file.registrationId);
    expect(aged).toMatchObject({ status: "expired", applied: false });
    expect(await registrationStatusOf(file.registrationId)).toBe("pending_payment");
    expect(await receiptsOf(file.registrationId)).toHaveLength(0);

    await page.reload();
    await expect(page.getByText(t.expired.title)).toBeVisible();
    await expectSound(page);
    await pay(page, payerNumber("01"));
    await expect(receiptLink(page)).toBeVisible({ timeout: 40_000 });
    expect((await paymentsOf(file.registrationId)).map((p) => p.status)).toEqual(["expired", "confirmed"]);
  });

  test("04 late, seat still free: the money found after the 15 minutes pays the file, marked late", async ({
    request,
  }) => {
    const file = await holdSeat({ quota: 5 });
    await insertAgedPayment({ file, ending: "04", minutesAgo: 17 });
    await setHold(file.registrationId, -2);

    const report = await runReconciliation(request);
    expect(report.settled).toBeGreaterThanOrEqual(1);

    const [payment] = await paymentsOf(file.registrationId);
    expect(payment).toMatchObject({ status: "confirmed", late: true, applied: true, amount_fcfa: 5000 });
    expect(await registrationStatusOf(file.registrationId)).toBe(COMPLETED);
    expect(await receiptsOf(file.registrationId)).toEqual([{ number: 1, amount_fcfa: 5000 }]);
    expect(await refundsOf(file.registrationId)).toHaveLength(0);
  });

  test("04 late, no seat left: the money is kept, nobody is credited, Finance sees a priority refund", async ({
    page,
    request,
  }) => {
    const event = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: 1, priceFcfa: 5000 }]);
    const late = await holdSeat({ event });
    await insertAgedPayment({ file: late, ending: "04", minutesAgo: 17 });
    // The hold ran out: the only seat is free for somebody else, who takes it before the late payment is found.
    await setHold(late.registrationId, -2);
    const other = await holdSeat({ event });

    const report = await runReconciliation(request);
    expect(report.settled).toBeGreaterThanOrEqual(1);

    const [payment] = await paymentsOf(late.registrationId);
    expect(payment).toMatchObject({ status: "confirmed", late: true, applied: false, amount_fcfa: 5000 });
    expect(["paid", "documents_review", "validated"]).not.toContain(await registrationStatusOf(late.registrationId));
    expect(await receiptsOf(late.registrationId)).toHaveLength(0);
    expect(await refundsOf(late.registrationId)).toEqual([
      expect.objectContaining({ reason: "late_no_seat", priority: true, status: "requested", amount_fcfa: 5000 }),
    ]);
    // The person who really holds the seat is not touched.
    expect(await registrationStatusOf(other.registrationId)).toBe("pending_payment");

    // Finance finds it first in the list of refunds, with its reason.
    await signInAsFinance(page, event.id);
    await page.goto(`/staff/evenements/${event.id}/paiements?vue=remboursements`);
    await expect(main(page)).toContainText(finance.refunds.priority);
    await expect(main(page)).toContainText(finance.refunds.reasons.late_no_seat);
    await expectSound(page);
  });

  test("06 duplicate: the same notification three times has the effect of one", async ({ page }) => {
    const file = await holdSeat();
    await openFile(page, file);

    await pay(page, payerNumber("06"));
    await expect(receiptLink(page)).toBeVisible({ timeout: 40_000 });
    // The mock sends its three copies 3, 4 and 5 seconds after the request: let the last ones arrive.
    await page.waitForTimeout(6_000);

    const [payment, ...others] = await paymentsOf(file.registrationId);
    expect(others).toHaveLength(0);
    expect(payment).toMatchObject({ status: "confirmed", applied: true });
    expect(await webhookEventsOf(payment!.id)).toHaveLength(1);
    expect(await receiptsOf(file.registrationId)).toHaveLength(1);
    expect(await registrationStatusOf(file.registrationId)).toBe(COMPLETED);
  });

  test("07 amount mismatch: nothing is credited, the person is told not to pay again, Finance decides with a reason", async ({
    page,
  }) => {
    const file = await holdSeat({ priceFcfa: 5000 });
    await openFile(page, file);

    await pay(page, payerNumber("07"));
    await expect(page.getByRole("heading", { name: t.mismatch.title })).toBeVisible({ timeout: 40_000 });
    await expectSound(page);
    const [held] = await paymentsOf(file.registrationId);
    expect(held).toMatchObject({ status: "mismatch", applied: false, received_amount_fcfa: 4000, amount_fcfa: 5000 });
    expect(await registrationStatusOf(file.registrationId)).toBe("pending_payment");
    expect(await receiptsOf(file.registrationId)).toHaveLength(0);

    // Finance sees it in "À vérifier", with both amounts, and accepts the money after checking the operator's portal.
    await signInAsFinance(page, file.event.id);
    await page.goto(`/staff/evenements/${file.event.id}/paiements?vue=a-verifier`);
    await expect(main(page)).toContainText(finance.verify.why.mismatch(formatFcfa(4000), formatFcfa(5000)));
    await expectSound(page);
    await page.getByRole("button", { name: new RegExp(`^${finance.verify.decide}`) }).click();
    const dialog = page.getByRole("dialog", { name: finance.verify.dialogTitle });
    await dialog.getByLabel(finance.verify.reason).fill("Vu dans le portail de l’opérateur : 4 000 FCFA reçus.");
    await dialog.getByLabel(finance.verify.providerRef).fill("E2E-REF-0001");
    await dialog.getByRole("button", { name: finance.verify.submit }).click();
    await expect(dialog.getByRole("status")).toContainText(finance.verify.done("confirmed"));

    const [settled] = await paymentsOf(file.registrationId);
    expect(settled).toMatchObject({ status: "confirmed", applied: true, late: false });
    expect(await registrationStatusOf(file.registrationId)).toBe(COMPLETED);
    expect(await receiptsOf(file.registrationId)).toHaveLength(1);
  });

  test("08 forged signature: refused and logged, the payment stays waiting, the genuine notification is accepted once", async ({
    page,
    request,
  }) => {
    const started = new Date();
    const file = await holdSeat({ priceFcfa: 5000 });
    await openFile(page, file);

    // The mock itself sends a forged notification two seconds after the request: the application must not move.
    await pay(page, payerNumber("08"));
    await expect(waitingHeading(page)).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(5_000);
    await expect(waitingHeading(page)).toBeVisible();
    const [waiting] = await paymentsOf(file.registrationId);
    expect(waiting).toMatchObject({ status: "pending", applied: false });
    expect(await receiptsOf(file.registrationId)).toHaveLength(0);
    await expect.poll(() => rejectionsSince(started)).toBeGreaterThanOrEqual(1);

    // The same refusals from outside, each one without any effect and without detail for whoever sent it.
    const genuine = successNotification({
      reference: waiting!.unique_reference,
      amountFcfa: 5000,
      providerRef: waiting!.provider_ref,
    });
    const forged = await postNotification(request, genuine, { secret: "not-the-secret-of-the-aggregator" });
    expect(forged).toEqual({ status: 401, body: { received: false } });
    const unsigned = await postNotification(request, genuine, { omitSignature: true });
    expect(unsigned.status).toBe(401);
    const stale = await postNotification(request, genuine, { timestamp: Math.floor(Date.now() / 1000) - 600 });
    expect(stale.status).toBe(401);
    const malformed = await postNotification(request, "{not json");
    expect(malformed.status).toBe(401);
    expect((await paymentsOf(file.registrationId))[0]).toMatchObject({ status: "pending" });

    // The genuine one, signed with the real secret, settles the payment; its replays change nothing (T18).
    const first = await postNotification(request, genuine);
    expect(first).toEqual({ status: 200, body: { received: true } });
    const replay = await postNotification(request, genuine);
    expect(replay.status).toBe(200);
    const [settled] = await paymentsOf(file.registrationId);
    expect(settled).toMatchObject({ status: "confirmed", applied: true });
    expect(await webhookEventsOf(settled!.id)).toHaveLength(1);
    expect(await receiptsOf(file.registrationId)).toHaveLength(1);
    expect(await registrationStatusOf(file.registrationId)).toBe(COMPLETED);

    // And the screen follows the database, not the other way round.
    await page.reload();
    await expect(main(page)).toContainText(messages.registration.done.validated);
  });

  test("05 notification lost: “Vérifier maintenant” asks the operator and finds the payment", async ({ page }) => {
    const file = await holdSeat();
    await openFile(page, file);

    await pay(page, payerNumber("05"));
    await expect(waitingHeading(page)).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: t.waiting.checkNow }).click();
    await expect(receiptLink(page)).toBeVisible({ timeout: 40_000 });
    const [payment] = await paymentsOf(file.registrationId);
    expect(payment).toMatchObject({ status: "confirmed", applied: true, late: false });
    expect(await receiptsOf(file.registrationId)).toHaveLength(1);
  });

  test("99 aggregator unreachable: nothing was asked, the person is told so and can try again at once", async ({
    page,
  }) => {
    const file = await holdSeat();
    await openFile(page, file);

    await pay(page, payerNumber("99"));
    await expect(main(page).getByRole("alert")).toHaveText(t.refusals.INITIATION_ECHOUEE);
    const [failed] = await paymentsOf(file.registrationId);
    expect(failed).toMatchObject({ status: "failed", applied: false });
    expect(await registrationStatusOf(file.registrationId)).toBe("pending_payment");

    await pay(page, payerNumber("01"));
    await expect(receiptLink(page)).toBeVisible({ timeout: 40_000 });
    expect((await paymentsOf(file.registrationId)).map((p) => p.status)).toEqual(["failed", "confirmed"]);
  });
});
