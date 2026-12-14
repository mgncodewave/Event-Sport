import { expect, test } from "@playwright/test";
import { sql } from "./helpers/documents";
import { signInByPhone } from "./helpers/participants";
import { holdSeat, receiptsOf, registrationStatusOf } from "./helpers/payments";
import { createStaff, staffSignIn } from "./helpers/staff";

/*
 * E2 with the real database and storage: the organizer sets the Airtel number, a participant pays "by hand" and declares it
 * with a screenshot, the organizer opens the proof (a 5-minute link) and confirms, the numbered receipt carries a code that
 * anyone can check. Fraud guards: the same transaction cannot pay two files, a file that is not a photo or a PDF is
 * refused whatever its name, a stranger cannot read a proof. No money moves: nothing talks to an operator.
 */

// 1x1 PNG.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

test.describe("E2 paiement manuel Airtel/Moov avec Supabase @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Full flows run once, on the phone profile");
    test.setTimeout(240_000);
  });

  test("declare, check the proof, confirm, receipt with a public check", async ({ page, browser }, info) => {
    const file = await holdSeat({ priceFcfa: 5000 });
    const finance = await createStaff("finance", { eventId: file.event.id });
    await staffSignIn(page, finance);

    // The organizer sets the number participants pay to.
    await page.goto(`/staff/evenements/${file.event.id}/paiements-manuels`);
    const airtel = page.locator("form", { hasText: "Airtel Money" });
    await airtel.getByLabel("Numéro de réception").fill("+241 07 12 34 56");
    await airtel.getByLabel("Nom du titulaire").fill("Association Exemple");
    await airtel.getByLabel("Proposer ce moyen de paiement").check();
    await airtel.getByRole("button", { name: "Enregistrer" }).click();
    await expect(page.getByRole("status")).toContainText("Airtel Money enregistré");

    // The participant, in another browser.
    const ctx = await browser.newContext({ baseURL: info.project.use.baseURL });
    const mine = await ctx.newPage();
    await signInByPhone(mine, file.account);
    await mine.goto(`/inscriptions/${file.registrationId}`);
    await expect(mine.getByText("+241 07 12 34 56")).toBeVisible();
    await mine.getByLabel("Numéro de transaction").fill("MP2612E2A001");
    await mine
      .locator('input[name="proof"]')
      .setInputFiles({ name: "capture.png", mimeType: "image/png", buffer: PNG });
    await mine.getByRole("button", { name: "J'ai payé, déclarer mon paiement" }).click();
    await expect(mine.getByRole("heading", { name: "Paiement déclaré" })).toBeVisible({ timeout: 20_000 });
    expect(
      (
        await sql("select name from storage.objects where bucket_id = 'payment-proofs' and name like $1", [
          `${file.registrationId}/%`,
        ])
      ).length,
    ).toBe(1);
    expect(await registrationStatusOf(file.registrationId)).toBe("pending_payment");

    // Guards, through the API with the participant's session: duplicated transaction, fake photo.
    const other = await holdSeat({ priceFcfa: 5000, event: file.event });
    const otherCtx = await browser.newContext({ baseURL: info.project.use.baseURL });
    const otherPage = await otherCtx.newPage();
    await signInByPhone(otherPage, other.account);
    const dup = await otherPage.request.post("/api/paiements/manuel", {
      multipart: { registrationId: other.registrationId, operator: "airtel", transactionId: "mp2612e2a001" },
    });
    expect((await dup.json()).code).toBe("TRANSACTION_DEJA_UTILISEE");
    const fake = await otherPage.request.post("/api/paiements/manuel", {
      multipart: {
        registrationId: other.registrationId,
        operator: "airtel",
        transactionId: "MP2612E2A002",
        proof: { name: "capture.png", mimeType: "image/png", buffer: Buffer.from("<script>alert(1)</script>") },
      },
    });
    expect(fake.status()).toBe(400);
    const paymentId = (
      await sql<{ payment_id: string }>(
        "select payment_id from public.manual_payments where transaction_id = 'MP2612E2A001'",
      )
    )[0]!.payment_id;
    const spy = await otherPage.request.get(`/api/paiements/${paymentId}/preuve`);
    expect(spy.status()).toBe(404); // a stranger cannot read someone else's proof

    // The organizer checks the proof (5-minute link) and confirms.
    await page.goto(`/staff/evenements/${file.event.id}/paiements-manuels`);
    await expect(page.getByText("MP2612E2A001")).toBeVisible();
    const proof = await page.request.get(`/api/paiements/${paymentId}/preuve`);
    expect(proof.ok()).toBe(true);
    expect((await proof.json()).expiresInSeconds).toBe(300);
    await page.getByRole("button", { name: "Confirmer" }).click();
    await expect.poll(() => registrationStatusOf(file.registrationId), { timeout: 20_000 }).not.toBe("pending_payment");
    const receipts = await receiptsOf(file.registrationId);
    expect(receipts).toHaveLength(1);

    // The receipt carries a code anyone can check, and a wrong code finds nothing.
    const code = (
      await sql<{ verification_code: string }>(
        "select verification_code from public.receipts where registration_id = $1",
        [file.registrationId],
      )
    )[0]!.verification_code;
    await mine.goto(`/inscriptions/${file.registrationId}/recu`);
    await expect(mine.getByText(`/verifier-recu/${code}`)).toBeVisible();
    const anonymous = await browser.newContext({ baseURL: info.project.use.baseURL });
    const visitor = await anonymous.newPage();
    await visitor.goto(`/verifier-recu/${code}`);
    await expect(visitor.getByRole("heading", { name: "Reçu authentique" })).toBeVisible();
    await visitor.goto("/verifier-recu/000000000000");
    await expect(visitor.getByRole("heading", { name: "Reçu introuvable" })).toBeVisible();
    await ctx.close();
    await otherCtx.close();
    await anonymous.close();
  });
});
