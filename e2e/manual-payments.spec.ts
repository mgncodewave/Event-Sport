import { expect, test, type Page } from "@playwright/test";
import { formatFcfa } from "../src/lib/money";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";
import {
  addSelfParticipant,
  api,
  createAccount,
  createDraft,
  createOpenEvent,
  mintAccessToken,
  reservePlace,
  signInByPhone,
  type OpenEvent,
} from "./helpers/participants";
import { holdSeat, registrationStatusOf, type HeldFile } from "./helpers/payments";
import { adminClient, createStaff, staffSignIn } from "./helpers/staff";

/*
 * E2, manual Airtel Money / Moov Money payment, end to end: the participant's screens, the organizer's queue, the
 * receipt (printed and checked in public) and the database rules reached through the real HTTP API, one session per
 * account. Every assertion about money reads the database, not the screen.
 */

const t = messages.payments;
const m = t.manual;
const s = t.manualStaff;
const main = (page: Page) => page.locator("main:visible");

type Rpc = { ok: boolean; code: string; decision?: string | null; payment_id?: string | null };

async function publishNumbers(eventId: string) {
  const { error } = await adminClient()
    .from("payment_methods")
    .insert([
      { event_id: eventId, operator: "airtel", phone_e164: "+24177000001", beneficiary_name: "Exemple Club" },
      { event_id: eventId, operator: "moov", phone_e164: "+24162000001", beneficiary_name: "Exemple Club" },
    ]);
  if (error) throw new Error(`numbers not published: ${error.message}`);
}

async function rpc(token: string, name: string, args: Record<string, unknown>) {
  const answer = await api<Rpc[] | { code?: string }>(token, "POST", `rpc/${name}`, args);
  const row = Array.isArray(answer.body) ? answer.body[0] : undefined;
  const error = Array.isArray(answer.body) ? undefined : answer.body?.code;
  return { status: answer.status, row, error };
}

/** Start and declare as the owner, through the database functions the routes call (hash and mask as the route does). */
async function startAndDeclare(file: { token: string; registrationId: string }, operator: string, txn: string) {
  const started = await rpc(file.token, "start_manual_payment", { p_registration_id: file.registrationId });
  expect(started.row?.ok).toBe(true);
  const paymentId = started.row?.payment_id as string;
  const declared = await rpc(file.token, "declare_manual_payment", {
    p_payment_id: paymentId,
    p_operator: operator,
    p_sender_masked: "+241 77 •• •• 01",
    p_sender_hash: "a".repeat(64),
    p_transaction_id: txn,
    p_paid_at: new Date(Date.now() - 60_000).toISOString(),
  });
  return { paymentId, code: declared.row?.code };
}

async function seatIn(event: OpenEvent) {
  const account = await createAccount({ age: 30 });
  const participantId = await addSelfParticipant(account.id);
  const token = mintAccessToken(account.id);
  const registrationId = await createDraft(token, event.id, participantId, event.categories["Adultes"]!);
  const held = await reservePlace(token, registrationId, false);
  if (held.status !== 200 || !held.body[0]?.ok) throw new Error("seat not held");
  return { account, token, registrationId };
}

const uniqueTxn = (prefix: string) =>
  `${prefix}${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 1e4)}`;

test.describe("E2 paiement manuel @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Database-heavy: runs once, on the phone profile");
    test.setTimeout(240_000);
  });

  test("20 confirmations at the same instant take receipt numbers 1 to 20, without gap or repeat", async () => {
    const event = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: 25, priceFcfa: 3000 }]);
    await publishNumbers(event.id);
    const files = await Promise.all(Array.from({ length: 20 }, () => seatIn(event)));
    const payments = [];
    for (const [i, file] of files.entries()) {
      const declared = await startAndDeclare(file, i % 2 ? "moov" : "airtel", uniqueTxn(`C${i}X`));
      expect(declared.code).toBe("OK");
      payments.push(declared.paymentId);
    }
    const financeAccount = await createStaff("finance");
    const finance = mintAccessToken(financeAccount.id, "aal2");
    const answers = await Promise.all(
      payments.map((id) =>
        rpc(finance, "verify_manual_payment", { p_payment_id: id, p_decision: "confirm", p_received: 3000 }),
      ),
    );
    expect(answers.map((a) => a.row?.ok)).toEqual(Array(20).fill(true));
    const { data } = await adminClient().from("receipts").select("number").eq("event_id", event.id).order("number");
    expect(data?.map((row) => row.number)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  test("Moov, refusal then a new declaration, a question, a partial amount, a reused transaction, a stranger", async () => {
    const event = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: 5, priceFcfa: 5000 }]);
    await publishNumbers(event.id);
    const finance = mintAccessToken((await createStaff("finance")).id, "aal2");
    const other = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: 5, priceFcfa: 5000 }]);
    const stranger = mintAccessToken((await createStaff("finance", { eventId: other.id })).id, "aal2");

    // Moov: refused, declared again with the right transfer, confirmed.
    const a = await seatIn(event);
    const txnA = uniqueTxn("MV");
    const first = await startAndDeclare(a, "moov", txnA);
    expect(first.code).toBe("OK");
    expect(
      (
        await rpc(finance, "verify_manual_payment", {
          p_payment_id: first.paymentId,
          p_decision: "reject",
          p_note: "Aucun transfert reçu",
        })
      ).row?.ok,
    ).toBe(true);
    const again = await rpc(a.token, "declare_manual_payment", {
      p_payment_id: first.paymentId,
      p_operator: "moov",
      p_sender_masked: "+241 62 •• •• 01",
      p_sender_hash: "b".repeat(64),
      p_transaction_id: `${txnA}B`,
      p_paid_at: new Date().toISOString(),
    });
    expect(again.row?.code).toBe("OK");
    // A member of another event's finance cannot decide (not found, as for a payment that does not exist).
    expect(
      (
        await rpc(stranger, "verify_manual_payment", {
          p_payment_id: first.paymentId,
          p_decision: "confirm",
          p_received: 5000,
        })
      ).error,
    ).toBe("P0002");
    expect(
      (
        await rpc(finance, "verify_manual_payment", {
          p_payment_id: first.paymentId,
          p_decision: "confirm",
          p_received: 5000,
        })
      ).row?.ok,
    ).toBe(true);
    expect(await registrationStatusOf(a.registrationId)).toMatch(/^(paid|validated)$/);

    // A question, an answer, then a partial amount: a receipt for 2 000 and a balance of 3 000 to pay.
    const b = await seatIn(event);
    const second = await startAndDeclare(b, "airtel", uniqueTxn("AI"));
    expect(
      (
        await rpc(finance, "verify_manual_payment", {
          p_payment_id: second.paymentId,
          p_decision: "needs_info",
          p_note: "Envoie la capture",
        })
      ).row?.ok,
    ).toBe(true);
    const answered = await rpc(b.token, "declare_manual_payment", {
      p_payment_id: second.paymentId,
      p_operator: "airtel",
      p_sender_masked: "+241 77 •• •• 02",
      p_sender_hash: "c".repeat(64),
      p_transaction_id: uniqueTxn("AJ"),
      p_paid_at: new Date().toISOString(),
    });
    expect(answered.row?.code).toBe("OK");
    expect(
      (
        await rpc(finance, "verify_manual_payment", {
          p_payment_id: second.paymentId,
          p_decision: "confirm",
          p_received: 2000,
        })
      ).row?.code,
    ).toBe("MONTANT_DIFFERENT");
    const partial = await rpc(finance, "verify_manual_payment", {
      p_payment_id: second.paymentId,
      p_decision: "confirm",
      p_received: 2000,
      p_accept_difference: true,
    });
    expect(partial.row?.decision).toBe("partial");
    const { data: rows } = await adminClient()
      .from("payments")
      .select("status, amount_fcfa, received_amount_fcfa")
      .eq("registration_id", b.registrationId)
      .order("created_at");
    expect(rows).toEqual([
      { status: "confirmed", amount_fcfa: 5000, received_amount_fcfa: 2000 },
      { status: "awaiting_payment", amount_fcfa: 3000, received_amount_fcfa: null },
    ]);
    expect(await registrationStatusOf(b.registrationId)).toBe("pending_payment");

    // The transaction of the first file cannot pay a third one.
    const c = await seatIn(event);
    const reused = await startAndDeclare(c, "moov", `${txnA}B`);
    expect(reused.code).toBe("TRANSACTION_DEJA_UTILISEE");
  });

  test("Airtel through the screens: instructions, declaration, organizer check, receipt printed and checked in public", async ({
    page,
    browser,
  }) => {
    const file: HeldFile = await holdSeat();
    await publishNumbers(file.event.id);
    const txn = uniqueTxn("TX");

    // Participant: instructions, then the declaration.
    await signInByPhone(page, file.account);
    await page.goto(`/inscriptions/${file.registrationId}`);
    await expect(page.getByRole("heading", { name: m.title })).toBeVisible();
    await page.getByRole("button", { name: m.start }).click();
    await expect(page.getByText(/^ES-\d{4}-[2-9A-HJKMNP-Z]{6}$/)).toBeVisible();
    await expect(main(page)).toContainText("+241 77 00 00 01");
    await expectNoSeriousA11yViolations(page);
    await page.getByRole("radio", { name: t.panel.airtel }).check();
    await page.getByLabel(m.senderPhone).fill("77 12 34 56");
    await page.getByLabel(m.transactionId).fill(txn.toLowerCase());
    await page.getByRole("button", { name: m.submit }).click();
    await expect(page.getByText(m.states.declared)).toBeVisible();
    const { data: declared } = await adminClient()
      .from("payments")
      .select("id, status, transaction_id, payer_masked")
      .eq("registration_id", file.registrationId)
      .single();
    expect(declared).toMatchObject({ status: "declared", transaction_id: txn, payer_masked: "+241 77 •• •• 56" });
    await expectNoSeriousA11yViolations(page);

    // Organizer: the queue, the warning, the decision.
    const financeAccount = await createStaff("finance");
    const staffContext = await browser.newContext();
    const staff = await staffContext.newPage();
    await staffSignIn(staff, financeAccount, `/staff/paiements/a-verifier?evenement=${file.event.id}`);
    await expect(staff.getByText(s.warning).first()).toBeVisible();
    await expect(main(staff)).toContainText(txn);
    await expectNoSeriousA11yViolations(staff);
    await staff.getByRole("button", { name: /^Vérifier le paiement de/ }).click();
    await expect(staff.getByRole("dialog")).toBeVisible();
    await expectNoSeriousA11yViolations(staff);
    await staff.getByRole("button", { name: s.submit }).click();
    await expect(staff.getByRole("dialog")).toContainText(/Paiement confirmé/);
    expect(await registrationStatusOf(file.registrationId)).toMatch(/^(paid|validated)$/);

    // Receipt: printable page, then the public check.
    await page.goto(`/inscriptions/${file.registrationId}/recu`);
    await expect(page).toHaveURL(/\/recus\/[0-9a-f-]{36}$/);
    await expect(main(page)).toContainText(t.receipt.number(1));
    await expect(main(page)).toContainText(formatFcfa(5000));
    await expect(main(page)).toContainText(t.receipt.fiscal);
    await expectNoSeriousA11yViolations(page);
    await page.emulateMedia({ media: "print" });
    await page.screenshot({ path: test.info().outputPath("recu-impression.png"), fullPage: true });
    await expect(page.getByRole("button", { name: t.receipt.print })).toBeHidden();
    await page.emulateMedia({ media: "screen" });

    const { data: receipt } = await adminClient()
      .from("receipts")
      .select("id, verification_code")
      .eq("registration_id", file.registrationId)
      .single();
    const visitorContext = await browser.newContext();
    const visitor = await visitorContext.newPage();
    await visitor.goto(`/verifier-recu/${receipt!.verification_code}`);
    await expect(visitor.getByText(t.verifyReceipt.valid)).toBeVisible();
    await expect(main(visitor)).not.toContainText(file.account.lastName);
    await expectNoSeriousA11yViolations(visitor);

    // Finance voids it: the paper now reads voided in public.
    await staff.goto(`/recus/${receipt!.id}`);
    await staff.getByRole("button", { name: s.voidReceiptFor(t.receipt.number(1)) }).click();
    await staff.getByLabel(s.voidReason).fill("Erreur de saisie");
    await staff.getByRole("button", { name: s.voidSubmit }).last().click();
    await expect(staff.getByRole("dialog")).toContainText(s.voidDone);
    await visitor.reload();
    await expect(visitor.getByText(t.verifyReceipt.voided)).toBeVisible();
  });
});
