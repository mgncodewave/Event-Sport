import { expect, test, type APIRequestContext, type Browser, type BrowserContext, type Page } from "@playwright/test";
import sharp from "sharp";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";
import { expectNoLayoutProblems } from "./layout";
import {
  accessLog,
  cardJpeg,
  deposit,
  documentsOf,
  FAKE_HTML,
  jpegWithMetadata,
  objectBytes,
  paidFile,
  PDF_WITH_SCRIPT,
  rawDeposit,
  registrationStatus,
  sql,
  viewLink,
  type PaidFile,
} from "./helpers/documents";
import { createOpenEvent, signInByPhone } from "./helpers/participants";
import { createStaff, staffSignIn, type StaffAccount } from "./helpers/staff";

const t = messages.documents;
const review = t.review;

/** The secret of the scheduled jobs of the test server (playwright.config.ts). */
const CRON_BEARER = "Bearer fake-cron-secret-for-e2e-only-0000000";

/** The screen must fit a 360 px phone and pass axe at every step the person sees. */
async function expectSound(page: Page) {
  await expectNoSeriousA11yViolations(page);
  await expectNoLayoutProblems(page);
}

/** A second browser, as another person: same device profile, own cookies. */
function newPerson(browser: Browser): Promise<BrowserContext> {
  return browser.newContext({ ...test.info().project.use });
}

/** A verifier or manager of the event, signed in through the real screens (password, then authenticator code). */
async function staffPage(context: BrowserContext, account: StaffAccount, next: string): Promise<Page> {
  const page = await context.newPage();
  await staffSignIn(page, account, next);
  return page;
}

const queueOf = (eventId: string) => `/staff/evenements/${eventId}/documents`;
const fileOf = (eventId: string, registrationId: string) => `${queueOf(eventId)}/${registrationId}`;

/** Ticks every verification of the paper on screen, as a verifier does before approving. */
async function tickChecks(page: Page) {
  const boxes = page.getByRole("group", { name: review.checklist.title }).getByRole("checkbox");
  const count = await boxes.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) await boxes.nth(i).check();
}

async function approveOnScreen(page: Page, expected: string) {
  await tickChecks(page);
  await page.getByTestId("approve").click();
  await expect(page.getByTestId("outcome")).toContainText(expected);
}

async function refuseOnScreen(page: Page, reason: string, comment: string, expected: string) {
  await page.getByTestId("reject").click();
  await page.getByTestId("reject-reason").selectOption({ label: reason });
  await page.getByTestId("reject-comment").fill(comment);
  await page.getByTestId("reject-confirm").click();
  await expect(page.getByTestId("outcome")).toContainText(expected);
}

/** The newest document of a type, as the database stores it. */
async function newest(file: PaidFile, type: string) {
  const [latest] = await documentsOf(file.registrationId, type);
  if (!latest) throw new Error(`no ${type} deposited`);
  return latest;
}

const statusIs = (registrationId: string, status: string) =>
  expect.poll(() => registrationStatus(registrationId), { timeout: 15_000 }).toBe(status);

test.describe("P06 documents et vérification @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Full flows run once, on the phone profile");
    test.setTimeout(150_000);
  });

  test("papers go from the deposit to the queue to a validated file, in under two minutes of review", async ({
    page,
    browser,
  }) => {
    const file = await paidFile([{ type: "identity" }, { type: "photo" }]);
    await signInByPhone(page, file.account);

    // S11: both papers are asked, nothing is deposited yet.
    await page.goto(`/inscriptions/${file.registrationId}/documents`);
    await expect(page.getByTestId("slot-identity")).toBeVisible();
    await expect(page.getByTestId("slot-photo")).toBeVisible();
    await expect(page.getByTestId("slot-state-identity")).toContainText(t.state.missing);
    await expectSound(page);

    // One paper is not enough to open the review; the second one sends the file to the verifiers.
    await deposit(page, file.registrationId, "identity");
    await statusIs(file.registrationId, "paid");
    await deposit(page, file.registrationId, "photo");
    await statusIs(file.registrationId, "documents_review");
    await expect(page.getByTestId("slot-state-photo")).toContainText(t.state.pending);
    await expectSound(page);

    // What is kept is the server's own clean copy, under a generated name in the account's folder.
    const identity = await newest(file, "identity");
    expect(identity).toMatchObject({ status: "pending" });
    expect(identity.storage_path).toMatch(
      new RegExp(`^${file.account.id}/${file.registrationId}/[0-9a-f-]{36}\\.jpg$`),
    );
    expect(await objectBytes(identity.storage_path!)).not.toBeNull();

    await page.goto(`/inscriptions/${file.registrationId}`);
    await expect(page.getByTestId("documents-progress")).toHaveText(t.openFile(0, 2));
    await expect(page.getByTestId("documents-card")).toContainText(t.card.reviewing);

    // S13: the verifier of THIS event finds the file in the queue.
    const verifier = await createStaff("document_verifier", { eventId: file.event.id });
    const person = await newPerson(browser);
    try {
      const staff = await staffPage(person, verifier, queueOf(file.event.id));
      await expect(staff.getByRole("heading", { name: review.title })).toBeVisible();
      await expectSound(staff);
      const open = staff.getByRole("link", { name: review.openFor(file.name) });
      await expect(open).toBeVisible();

      // The review of one file is timed: opening to validated, both papers (target: under 2 minutes).
      const startedAt = Date.now();
      await open.click();

      // S14: the paper is really shown (the signed, short-lived link worked), next to what was declared.
      await expect(staff.getByTestId("review-workspace")).toBeVisible();
      await expect(staff.getByTestId("declared")).toContainText(file.account.lastName);
      const image = staff.getByTestId("viewer").getByRole("img");
      await expect(image).toBeVisible();
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0)), {
          timeout: 15_000,
        })
        .toBeGreaterThan(0);
      await expectSound(staff);

      // Approving without the checks is refused on screen; with them, each paper is decided in turn.
      await staff.getByTestId("approve").click();
      await expect(staff.getByTestId("review-workspace").getByRole("alert")).toContainText(
        review.decide.checklistRequired,
      );
      await approveOnScreen(staff, review.decide.approved);
      await approveOnScreen(staff, review.decide.fileValidated);
      await expect(staff.getByTestId("file-done")).toBeVisible();
      const seconds = Math.round((Date.now() - startedAt) / 1000);
      test.info().annotations.push({ type: "review_seconds", description: String(seconds) });
      expect(seconds).toBeLessThan(120);

      await statusIs(file.registrationId, "validated");
      const decided = await documentsOf(file.registrationId);
      expect(decided.map((d) => d.status)).toEqual(["approved", "approved"]);

      // Everything the verifier did is on the consultation log (SEC-11).
      const log = await accessLog(identity.id);
      expect(log.map((entry) => entry.action)).toEqual(expect.arrayContaining(["view", "approve"]));
      expect(log.every((entry) => entry.actor_id === verifier.id)).toBe(true);

      // The queue is empty again.
      await staff.goto(queueOf(file.event.id));
      await expect(staff.getByRole("link", { name: review.openFor(file.name) })).toHaveCount(0);
      await expect(staff.getByText(review.empty)).toBeVisible();
    } finally {
      await person.close();
    }

    // The parent sees the result on the file.
    await page.goto(`/inscriptions/${file.registrationId}`);
    await expect(page.getByTestId("documents-progress")).toHaveText(t.openFile(2, 2));
    await expect(page.getByTestId("documents-card")).toContainText(t.allDone);
    await expectSound(page);
  });

  test("a manager alone is told that a file waits for a verifier, never a bare empty queue", async ({
    page,
    browser,
  }) => {
    const file = await paidFile([{ type: "identity" }]);
    await signInByPhone(page, file.account);
    await deposit(page, file.registrationId, "identity");
    await statusIs(file.registrationId, "documents_review");
    const manager = await createStaff("event_manager", { eventId: file.event.id });
    const managerPerson = await newPerson(browser);
    try {
      const boss = await staffPage(managerPerson, manager, queueOf(file.event.id));
      await expect(boss.getByText(review.awaitingVerifier(1))).toBeVisible();
      await expect(boss.getByText(review.empty)).toHaveCount(0);
      await expect(boss.getByRole("link", { name: review.manageTeam })).toHaveAttribute(
        "href",
        `/staff/evenements/${file.event.id}/equipe`,
      );
      await expectSound(boss);
    } finally {
      await managerPerson.close();
    }
  });

  test("a refusal gives its reason, the parent deposits again, a third refusal goes to a manager", async ({
    page,
    browser,
  }) => {
    test.setTimeout(240_000);
    const file = await paidFile([{ type: "identity" }]);
    await signInByPhone(page, file.account);
    const verifier = await createStaff("document_verifier", { eventId: file.event.id });
    const manager = await createStaff("event_manager", { eventId: file.event.id });
    const reasons = ["unreadable", "name_mismatch", "expired"] as const;
    const verifierPerson = await newPerson(browser);
    const managerPerson = await newPerson(browser);
    try {
      const staff = await staffPage(verifierPerson, verifier, queueOf(file.event.id));

      for (const [index, reason] of reasons.entries()) {
        const comment = `Précision numéro ${index + 1}`;
        await deposit(page, file.registrationId, "identity");
        await statusIs(file.registrationId, "documents_review");

        await staff.goto(fileOf(file.event.id, file.registrationId));
        await expect(staff.getByTestId("review-workspace")).toBeVisible();
        const last = index === reasons.length - 1;
        await refuseOnScreen(
          staff,
          t.reasons[reason],
          comment,
          last ? review.decide.escalated : review.decide.rejected,
        );

        // The database holds the decision, the reason and the count of refusals; the seat is kept.
        await statusIs(file.registrationId, "rejected");
        expect(await newest(file, "identity")).toMatchObject({ status: "rejected", rejection_code: reason });
        const refused = await documentsOf(file.registrationId, "identity");
        expect(refused.filter((d) => d.status === "rejected")).toHaveLength(index + 1);

        // S11: the parent sees the reason and the comment, and can try again.
        await page.goto(`/inscriptions/${file.registrationId}/documents`);
        await expect(page.getByTestId("slot-state-identity")).toContainText(t.state.rejected);
        await expect(page.getByTestId("slot-identity")).toContainText(`${t.reasonLabel} : ${t.reasons[reason]}`);
        await expect(page.getByTestId("slot-identity")).toContainText(comment);
        await expect(page.getByTestId("slot-identity")).toContainText(t.redo);
        await expectSound(page);
      }

      // After three refusals the file is out of the verifier's hands: not in the queue, not openable.
      await deposit(page, file.registrationId, "identity"); // the fourth paper
      await statusIs(file.registrationId, "documents_review");
      await staff.goto(queueOf(file.event.id));
      await expect(staff.getByText(review.empty)).toBeVisible();
      await expect(staff.getByRole("link", { name: review.openFor(file.name) })).toHaveCount(0);
      await staff.goto(fileOf(file.event.id, file.registrationId));
      await expect(staff.getByTestId("review-workspace")).toHaveCount(0);
      await expect(staff.getByRole("heading", { name: messages.notFound.title })).toBeVisible();

      // The manager of the event gets it, flagged, and decides.
      const boss = await staffPage(managerPerson, manager, queueOf(file.event.id));
      await expect(boss.getByRole("heading", { name: review.managerTitle })).toBeVisible();
      await expectSound(boss);
      await boss.getByRole("link", { name: review.openFor(file.name) }).click();
      await expect(boss.getByTestId("review-workspace")).toBeVisible();
      await expect(boss.getByText(review.escalatedBanner)).toBeVisible();
      await approveOnScreen(boss, review.decide.fileValidated);
      await statusIs(file.registrationId, "validated");
    } finally {
      await verifierPerson.close();
      await managerPerson.close();
    }

    // The three refusals stay on record after the file is validated.
    const all = await documentsOf(file.registrationId, "identity");
    expect(all.filter((d) => d.status === "rejected")).toHaveLength(3);
    expect(all.filter((d) => d.status === "approved")).toHaveLength(1);
  });

  test("T14: an expired, altered or foreign link, another event's verifier and a missing second factor are refused and logged", async ({
    page,
    browser,
  }) => {
    const file = await paidFile([{ type: "identity" }]);
    await signInByPhone(page, file.account);
    await deposit(page, file.registrationId, "identity");
    const document = await newest(file, "identity");

    const verifier = await createStaff("document_verifier", { eventId: file.event.id });
    const otherEvent = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: 5, priceFcfa: 2000 }]);
    const outsider = await createStaff("document_verifier", { eventId: otherEvent.id });
    const noSecondFactor = await createStaff("document_verifier", { eventId: file.event.id });

    const openUrl = (token: string | null) =>
      `/api/documents/${document.id}/view${token === null ? "" : `?t=${encodeURIComponent(token)}`}`;
    const attempt = async (request: APIRequestContext, token: string | null, headers: Record<string, string> = {}) => {
      const before = (await accessLog(document.id)).length;
      const response = await request.get(openUrl(token), { headers, maxRedirects: 0 });
      return { response, logged: (await accessLog(document.id)).slice(before) };
    };

    const verifierPerson = await newPerson(browser);
    const outsiderPerson = await newPerson(browser);
    const weakPerson = await newPerson(browser);
    const strangerPerson = await newPerson(browser);
    try {
      await staffPage(verifierPerson, verifier, queueOf(file.event.id));
      await staffPage(outsiderPerson, outsider, queueOf(otherEvent.id));
      const verifierApi = verifierPerson.request;

      // The right person with a fresh link: the paper, never kept by a cache, shown in the page and not as a file.
      const granted = await attempt(verifierApi, viewLink(document.id, verifier.id));
      expect(granted.response.status()).toBe(200);
      expect(granted.response.headers()["content-type"]).toBe("image/jpeg");
      expect(granted.response.headers()["cache-control"]).toMatch(/no-store/);
      expect(granted.response.headers()["content-disposition"]).toBe("inline");
      expect(granted.response.headers()["x-content-type-options"]).toBe("nosniff");
      expect((await granted.response.body()).subarray(0, 2).toString("hex")).toBe("ffd8");
      expect(granted.logged.map((entry) => [entry.action, entry.actor_id])).toEqual([["view", verifier.id]]);

      // Opened as a page of its own (to save it), the same link is refused.
      const asPage = await attempt(verifierApi, viewLink(document.id, verifier.id), { "sec-fetch-dest": "document" });
      expect(asPage.response.status()).toBe(403);

      // A link that is expired, altered, missing, or made for someone or something else: refused, with its reason.
      const [payload, signature] = viewLink(document.id, verifier.id).split(".") as [string, string];
      // The first character carries six full bits of the signature (the last one only four), so this always changes it.
      const altered = `${payload}.${signature.startsWith("A") ? "B" : "A"}${signature.slice(1)}`;
      const refusedLinks = [
        { name: "expired", token: viewLink(document.id, verifier.id, -30), flag: "link_expired" },
        { name: "altered", token: altered, flag: "link_invalid" },
        { name: "missing", token: null, flag: "link_invalid" },
        { name: "someone else's", token: viewLink(document.id, outsider.id), flag: "link_mismatch" },
        {
          name: "another document's",
          token: viewLink("00000000-0000-4000-8000-00000000d0c1", verifier.id),
          flag: "link_mismatch",
        },
      ];
      for (const refused of refusedLinks) {
        const answer = await attempt(verifierApi, refused.token);
        expect(answer.response.status(), refused.name).toBe(403);
        expect(answer.response.headers()["cache-control"], refused.name).toMatch(/no-store/);
        expect(
          answer.logged.map((entry) => [entry.action, entry.flag, entry.actor_id]),
          refused.name,
        ).toEqual([["denied", refused.flag, verifier.id]]);
      }

      // A verifier of ANOTHER event, with a perfectly valid link of their own: refused by the database, and logged.
      const stranger = await attempt(outsiderPerson.request, viewLink(document.id, outsider.id));
      expect(stranger.response.status()).toBe(403);
      expect(stranger.logged.map((entry) => [entry.action, entry.actor_id])).toEqual([["denied", outsider.id]]);
      // ... and the file does not open on their screen either, even under their own event.
      const outsiderScreen = await outsiderPerson.newPage();
      await outsiderScreen.goto(fileOf(otherEvent.id, file.registrationId));
      await expect(outsiderScreen.getByTestId("review-workspace")).toHaveCount(0);
      await expect(outsiderScreen.getByRole("heading", { name: messages.notFound.title })).toBeVisible();

      // The parent who deposited it cannot open it through the verifiers' door either.
      const owner = await attempt(page.request, viewLink(document.id, file.account.id));
      expect(owner.response.status()).toBe(403);
      expect(owner.logged.map((entry) => [entry.action, entry.actor_id])).toEqual([["denied", file.account.id]]);

      // A verifier who passed the password but not the authenticator code is not a verifier yet.
      const signedIn = await weakPerson.request.post("/api/auth/staff/password", {
        data: { email: noSecondFactor.email, password: noSecondFactor.password },
      });
      expect(signedIn.ok()).toBe(true);
      const weak = await attempt(weakPerson.request, viewLink(document.id, noSecondFactor.id));
      expect(weak.response.status()).toBe(403);
      expect(weak.logged.map((entry) => [entry.action, entry.actor_id])).toEqual([["denied", noSecondFactor.id]]);

      // Nobody signed in: not even a log line is worth writing, and nothing is shown.
      const nobody = await attempt(strangerPerson.request, viewLink(document.id, verifier.id));
      expect(nobody.response.status()).toBe(401);
      expect(nobody.logged).toEqual([]);

      // The paper is still decided only by the right person: the verifier's own opening still works.
      const again = await attempt(verifierApi, viewLink(document.id, verifier.id));
      expect(again.response.status()).toBe(200);
    } finally {
      await verifierPerson.close();
      await outsiderPerson.close();
      await weakPerson.close();
      await strangerPerson.close();
    }
  });

  test("T13: a fake, an active PDF and an oversized file are refused, a photo loses its hidden data", async ({
    page,
  }) => {
    const file = await paidFile([{ type: "identity" }]);
    const stranger = await paidFile([{ type: "identity" }]);
    await signInByPhone(page, file.account);
    const kept = async () => (await documentsOf(file.registrationId)).filter((d) => d.status !== "uploading");

    // HTML wearing a photo's name and type: the first bytes tell what it is. No row, no object left.
    const html = await rawDeposit(page, file.registrationId, "identity", FAKE_HTML);
    expect(html).toMatchObject({ stage: "finalize", status: 400 });
    expect(html.body.fields).toEqual({ document: "format" });
    expect(await objectBytes(html.path!)).toBeNull();
    expect(await documentsOf(file.registrationId)).toEqual([]);

    // A PDF that asks the reader to run a script.
    const pdf = await rawDeposit(page, file.registrationId, "identity", PDF_WITH_SCRIPT, "application/pdf");
    expect(pdf).toMatchObject({ stage: "finalize", status: 400 });
    expect(pdf.body.fields).toEqual({ document: "pdf_active" });
    expect(await objectBytes(pdf.path!)).toBeNull();

    // Declared too big, declared as something that is not a paper, not asked for this file, someone else's file.
    const tooBig = await page.request.post("/api/documents/upload-url", {
      data: { registrationId: file.registrationId, type: "identity", contentType: "image/jpeg", size: 9 * 1024 * 1024 },
    });
    expect(tooBig.status()).toBe(400);
    expect(((await tooBig.json()) as { fields: Record<string, string> }).fields).toHaveProperty("size");
    const asHtml = await page.request.post("/api/documents/upload-url", {
      data: { registrationId: file.registrationId, type: "identity", contentType: "text/html", size: 100 },
    });
    expect(asHtml.status()).toBe(400);
    const notAsked = await rawDeposit(page, file.registrationId, "medical_certificate", await cardJpeg());
    expect(notAsked).toMatchObject({ stage: "upload-url", status: 400 });
    expect(notAsked.body.fields).toEqual({ document: "document_not_required" });
    const foreign = await rawDeposit(page, stranger.registrationId, "identity", await cardJpeg());
    expect(foreign).toMatchObject({ stage: "upload-url", status: 404 });
    expect(await documentsOf(stranger.registrationId)).toEqual([]);
    expect(await kept()).toEqual([]);

    // A real photo carrying a description and a copyright in its metadata comes back clean, re-encoded, renamed.
    const original = await jpegWithMetadata();
    expect(original.includes("position-secrete-12345")).toBe(true); // the test file really carries it
    const photo = await rawDeposit(page, file.registrationId, "identity", original);
    expect(photo).toMatchObject({ stage: "finalize", status: 200 });
    const [row] = await kept();
    expect(row).toMatchObject({ status: "pending" });
    expect(row!.storage_path).not.toBe(photo.path);
    expect(row!.storage_path).toMatch(new RegExp(`^${file.account.id}/${file.registrationId}/[0-9a-f-]{36}\\.jpg$`));
    expect(await objectBytes(photo.path!)).toBeNull(); // the incoming copy is gone
    const stored = await objectBytes(row!.storage_path!);
    expect(stored).not.toBeNull();
    const meta = await sharp(stored!).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.exif).toBeUndefined();
    expect(stored!.includes("position-secrete")).toBe(false);
    expect(stored!.includes("photographe-secret")).toBe(false);
  });

  test("T36: the files are due 30 days after the event, then removed with a report, and no longer open", async ({
    page,
    request,
  }) => {
    const file = await paidFile([{ type: "identity" }]);
    await signInByPhone(page, file.account);
    await deposit(page, file.registrationId, "identity");
    const document = await newest(file, "identity");
    const path = document.storage_path!;

    // Due 30 days after the end of the last session of the event.
    const [due] = await sql<{ ok: boolean }>(
      `select d.delete_after = (select max(s.ends_at) from public.event_sessions s where s.event_id = d.event_id) + interval '30 days' as ok
         from public.documents d where d.id = $1`,
      [document.id],
    );
    expect(due?.ok).toBe(true);
    expect(await objectBytes(path)).not.toBeNull();

    // Nothing is removed before its time, and the job refuses to run without its secret.
    expect((await request.get("/api/cron/documents")).status()).toBe(401);
    expect((await request.get("/api/cron/documents", { headers: { authorization: "Bearer wrong" } })).status()).toBe(
      401,
    );
    const early = await request.get("/api/cron/documents", { headers: { authorization: CRON_BEARER } });
    expect(early.status()).toBe(200);
    expect((await newest(file, "identity")).deleted_at).toBeNull();
    expect(await objectBytes(path)).not.toBeNull();

    // The day comes: the file and its object go, the decision record stays, and the run writes its report.
    await sql("update public.documents set delete_after = now() - interval '1 minute' where id = $1", [document.id]);
    const run = await request.get("/api/cron/documents", { headers: { authorization: CRON_BEARER } });
    expect(run.status()).toBe(200);
    const report = (await run.json()) as { due: number; deleted: number; failed: number; reportId: number | null };
    expect(report.due).toBeGreaterThanOrEqual(1);
    expect(report.deleted).toBeGreaterThanOrEqual(1);
    expect(report.failed).toBe(0);
    expect(report.reportId).not.toBeNull();

    const gone = await newest(file, "identity");
    expect(gone.deleted_at).not.toBeNull();
    expect(gone.storage_path).toBeNull();
    expect(await objectBytes(path)).toBeNull();
    const [row] = await sql<{ due: number; deleted: number; failed: number }>(
      "select due, deleted, failed from public.document_purge_reports where id = $1",
      [report.reportId],
    );
    expect(row).toMatchObject({ failed: 0 });
    expect(row!.deleted).toBeGreaterThanOrEqual(1);

    // A removed paper cannot be opened any more, whoever asks.
    const answer = await page.request.get(
      `/api/documents/${document.id}/view?t=${encodeURIComponent(viewLink(document.id, file.account.id))}`,
    );
    expect(answer.status()).toBe(404);
  });
});
