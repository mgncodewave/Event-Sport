import { expect, test, type Page } from "@playwright/test";
import { referenceOf } from "../src/features/registrations/status";
import { formatFcfa } from "../src/lib/money";
import { messages } from "../src/messages/fr";
import { expectNoSeriousA11yViolations } from "./a11y";
import { expectNoLayoutProblems } from "./layout";
import {
  addChild,
  addSelfParticipant,
  createAccount,
  createDraft,
  createOpenEvent,
  mintAccessToken,
  reservePlace,
  signInByPhone,
} from "./helpers/participants";
import { adminClient } from "./helpers/staff";

const t = messages.registration;

/** The file of the event as the database stores it (service role: nothing here is what the screen says). */
async function filesOf(eventId: string) {
  const { data, error } = await adminClient()
    .from("registrations")
    .select(
      "id, status, amount_fcfa, category_id, reserved_until, rules_accepted_at, consent_participation_at, consent_image_at, consent_health_at",
    )
    .eq("event_id", eventId)
    .order("created_at");
  if (error) throw new Error(`registrations unreadable: ${error.message}`);
  return data ?? [];
}

async function historyOf(registrationId: string): Promise<string[]> {
  const { data, error } = await adminClient()
    .from("registration_status_history")
    .select("to_status")
    .eq("registration_id", registrationId);
  if (error) throw new Error(`history unreadable: ${error.message}`);
  return (data ?? []).map((row) => row.to_status as string);
}

// The router keeps the pages already visited in the document (hidden), so only the visible `main` is the screen.
const main = (page: Page) => page.locator("main:visible");
const acceptRules = (page: Page) => page.getByRole("checkbox", { name: /J’ai lu et j’accepte le règlement/ });

/** The screen must fit a 360 px phone and pass axe at every step the person sees. */
async function expectSound(page: Page) {
  await expectNoSeriousA11yViolations(page);
  await expectNoLayoutProblems(page);
}

test.describe("P05 inscription avec Supabase @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Full flows run once, on the phone profile");
    test.setTimeout(120_000);
  });

  test("an adult picks a category, accepts the rules and holds a seat", async ({ page }) => {
    const event = await createOpenEvent([
      { label: "Adultes", ageMin: 18, ageMax: 40, quota: 5, priceFcfa: 2000 },
      { label: "Vétérans", ageMin: 41, ageMax: null, quota: 5, priceFcfa: 1000 },
    ]);
    const adult = await createAccount({ age: 30 });
    await signInByPhone(page, adult);

    // Step 1: only the category of the person's age is offered, with price and seats from the database.
    await page.goto(`/evenements/${event.slug}/inscription`);
    await expect(page.getByRole("heading", { level: 1, name: t.start.title })).toBeVisible();
    await expect(page.getByRole("radio", { name: /Adultes/ })).toBeVisible();
    await expect(page.getByRole("radio", { name: /Vétérans/ })).toHaveCount(0);
    await expect(main(page)).toContainText(formatFcfa(2000));
    await expect(main(page)).toContainText(t.start.seatsLeft(5));
    await expectSound(page);
    await page.getByRole("radio", { name: /Adultes/ }).check();
    await page.getByRole("button", { name: t.start.submit }).click();
    await expect(page).toHaveURL(/\/inscriptions\/[0-9a-f-]{36}$/);

    // Step 2: the draft is on file, nothing holds a seat yet, and the rules are asked for first.
    const [draft] = await filesOf(event.id);
    expect(draft).toMatchObject({ status: "draft", amount_fcfa: 2000, category_id: event.categories["Adultes"] });
    await expect(page.getByRole("heading", { name: t.file.checks })).toBeVisible();
    await expect(main(page)).toContainText(referenceOf(draft!.id));
    await expect(main(page)).toContainText(formatFcfa(2000));
    await expect(page.getByRole("checkbox", { name: /J’autorise mon enfant/ })).toHaveCount(0);
    await expectSound(page);
    await page.getByRole("button", { name: t.file.reserveOnline }).click();
    await expect(main(page).getByRole("alert")).toHaveText(t.codes.REGLEMENT_REQUIS);
    expect((await filesOf(event.id))[0]!.status).toBe("draft");

    // Step 3: the seat is held for 15 minutes, counted down on screen and by the database.
    await acceptRules(page).check();
    await page.getByRole("button", { name: t.file.reserveOnline }).click();
    await expect(page.getByRole("heading", { name: t.hold.onlineTitle })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("timer")).toContainText(/1[45]:\d\d/);
    const [held] = await filesOf(event.id);
    expect(held).toMatchObject({ status: "pending_payment", amount_fcfa: 2000 });
    const minutes = (Date.parse(held!.reserved_until as string) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(13);
    expect(minutes).toBeLessThan(15.5);
    await expectSound(page);

    // The file survives a reload, is listed, and the start screen only offers to open it.
    await page.reload();
    await expect(page.getByRole("heading", { name: t.hold.onlineTitle })).toBeVisible();
    await page.goto("/inscriptions");
    await expect(page.getByRole("heading", { level: 1, name: t.list.title })).toBeVisible();
    await expect(main(page)).toContainText(event.name);
    await expectSound(page);
    await page.goto(`/evenements/${event.slug}/inscription`);
    await expect(main(page)).toContainText(t.start.alreadyHere);
    await expect(page.getByRole("link", { name: t.start.view })).toBeVisible();
    expect(await filesOf(event.id)).toHaveLength(1);
  });

  test("a parent registers a child: the authorization is required, the health note stays private", async ({ page }) => {
    const event = await createOpenEvent([
      { label: "Adultes", ageMin: 18, ageMax: 40, quota: 5, priceFcfa: 2000 },
      { label: "Enfants", ageMin: 9, ageMax: 12, quota: 5, priceFcfa: 1000 },
    ]);
    const parent = await createAccount({ age: 35, sex: "female", withSelfParticipant: true });
    const child = await addChild(parent, { firstName: "Enfant", age: 11 });
    await signInByPhone(page, parent);

    await page.goto(`/evenements/${event.slug}/inscription`);
    // Two people, each with their own categories: the parent as an adult, the child as a child.
    await expect(page.getByRole("group", { name: new RegExp(`${parent.firstName} ${parent.lastName}`) })).toBeVisible();
    await expect(page.getByRole("group", { name: new RegExp(`${child.firstName} ${child.lastName}`) })).toBeVisible();
    await expect(page.getByRole("radio", { name: /Adultes/ })).toHaveCount(1);
    await expect(page.getByRole("radio", { name: /Enfants/ })).toHaveCount(1);
    await expectSound(page);
    await page.getByRole("radio", { name: /Enfants/ }).check();
    await page.getByRole("button", { name: t.start.submit }).click();
    await expect(page).toHaveURL(/\/inscriptions\/[0-9a-f-]{36}$/);

    // The parent's authorization is mandatory for a minor, and asked for in its own box.
    await expect(main(page)).toContainText(child.firstName);
    await expect(page.getByRole("checkbox", { name: /J’autorise mon enfant à participer/ })).toBeVisible();
    await acceptRules(page).check();
    await page.getByRole("button", { name: t.file.reserveOnline }).click();
    await expect(main(page).getByRole("alert")).toHaveText(t.codes.CONSENTEMENT_REQUIS);
    expect((await filesOf(event.id))[0]!.status).toBe("draft");

    await page.getByRole("checkbox", { name: /J’autorise mon enfant à participer/ }).check();
    await page.getByRole("checkbox", { name: /photos et vidéos/ }).check();
    await page.getByRole("checkbox", { name: /information de santé à l’organisation/ }).check();
    await page
      .getByRole("textbox", { name: t.file.healthLabel })
      .fill("Exemple : asthme léger, inhalateur dans le sac.");
    await expectSound(page);
    await page.getByRole("button", { name: t.file.reserveOnline }).click();
    await expect(page.getByRole("heading", { name: t.hold.onlineTitle })).toBeVisible({ timeout: 20_000 });

    const [file] = await filesOf(event.id);
    expect(file).toMatchObject({ status: "pending_payment", amount_fcfa: 1000 });
    expect(file!.consent_participation_at).not.toBeNull();
    expect(file!.consent_image_at).not.toBeNull();
    expect(file!.consent_health_at).not.toBeNull();
    const health = await adminClient()
      .from("registration_health")
      .select("info")
      .eq("registration_id", file!.id)
      .single();
    expect(health.data?.info).toBe("Exemple : asthme léger, inhalateur dans le sac.");
    // The note never reaches the recap, the list or the page text: only the owner's form reads it back.
    await expect(main(page)).not.toContainText("asthme");
    await expectSound(page);

    // The child is now "in progress", the parent is still free to register as an adult.
    await page.goto(`/evenements/${event.slug}/inscription`);
    await expect(page.getByRole("link", { name: t.start.view })).toHaveCount(1);
    await expect(page.getByRole("radio", { name: /Adultes/ })).toBeEnabled();
  });

  test("nobody opens another person's registration (T05)", async ({ page }) => {
    const event = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: 5, priceFcfa: 2000 }]);
    const owner = await createAccount({ age: 30 });
    const ownerParticipant = await addSelfParticipant(owner.id);
    const registrationId = await createDraft(
      mintAccessToken(owner.id),
      event.id,
      ownerParticipant,
      event.categories["Adultes"]!,
    );

    const stranger = await createAccount({ age: 28 });
    await signInByPhone(page, stranger);
    await page.goto(`/inscriptions/${registrationId}`);
    await expect(page.getByRole("heading", { name: messages.notFound.title })).toBeVisible();
    await expect(page.locator("body")).not.toContainText(owner.lastName);
    await expect(page.getByRole("heading", { name: t.file.checks })).toHaveCount(0);

    // The list of the stranger knows nothing about it either, and neither does the start screen.
    await page.goto("/inscriptions");
    await expect(main(page)).toContainText(t.list.empty);
    await expect(main(page)).not.toContainText(event.name);

    // A made-up identifier is the same page: nothing tells a real file from an invented one.
    await page.goto(`/inscriptions/00000000-0000-4000-8000-000000000bad`);
    await expect(page.getByRole("heading", { name: messages.notFound.title })).toBeVisible();
  });

  test("a hold that ran out is recorded, then the person can reserve again", async ({ page }) => {
    const event = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: 1, priceFcfa: 2000 }]);
    const account = await createAccount({ age: 30 });
    const participant = await addSelfParticipant(account.id);
    const token = mintAccessToken(account.id);
    const registrationId = await createDraft(token, event.id, participant, event.categories["Adultes"]!);
    expect((await reservePlace(token, registrationId)).body[0]).toMatchObject({ ok: true, code: "OK" });
    const admin = adminClient();
    const lapse = (minutes: number) =>
      admin
        .from("registrations")
        .update({ reserved_until: new Date(Date.now() - minutes * 60_000).toISOString() })
        .eq("id", registrationId);

    await signInByPhone(page, account);
    await page.goto(`/inscriptions/${registrationId}`);
    await expect(page.getByRole("heading", { name: t.hold.onlineTitle })).toBeVisible();

    // The time is up (15 minutes pass): the seat is free for others at once, even before any job has run.
    expect((await lapse(1)).error).toBeNull();
    await page.reload();
    await expect(page.getByRole("heading", { name: t.expired.title })).toBeVisible();
    await expect(page.getByRole("heading", { name: t.hold.onlineTitle })).toHaveCount(0);
    await expectSound(page);

    // Reserving again needs the rules again (an explicit act each time) and takes a new hold.
    await acceptRules(page).check();
    await page.getByRole("button", { name: t.file.reserveAgain }).click();
    await expect(page.getByRole("heading", { name: t.hold.onlineTitle })).toBeVisible({ timeout: 20_000 });
    expect((await filesOf(event.id))[0]).toMatchObject({ status: "pending_payment" });

    // Same again once the hourly job has recorded the expiry: the screen reads the same and so does the way back.
    expect((await lapse(1)).error).toBeNull();
    const cleanup = await admin.rpc("registrations_cleanup");
    expect(cleanup.error).toBeNull();
    expect((await filesOf(event.id))[0]).toMatchObject({ status: "expired" });
    await page.reload();
    await expect(page.getByRole("heading", { name: t.expired.title })).toBeVisible();
    await acceptRules(page).check();
    await page.getByRole("button", { name: t.file.reserveAgain }).click();
    await expect(page.getByRole("heading", { name: t.hold.onlineTitle })).toBeVisible({ timeout: 20_000 });

    // Three holds, two expiries, and not one seat counted twice.
    const history = await historyOf(registrationId);
    expect(history.filter((s) => s === "pending_payment")).toHaveLength(3);
    expect(history.filter((s) => s === "expired")).toHaveLength(2);
    expect((await filesOf(event.id)).filter((f) => f.status === "pending_payment")).toHaveLength(1);
  });

  test("a category that fills up while the form is open: no seat, a clear way to another category", async ({
    page,
  }) => {
    const event = await createOpenEvent([
      { label: "Petite catégorie", ageMin: 18, ageMax: 40, quota: 1, priceFcfa: 2000 },
      { label: "Catégorie ouverte", ageMin: 18, ageMax: 60, quota: 5, priceFcfa: 3000 },
    ]);
    const first = await createAccount({ age: 30 });
    const second = await createAccount({ age: 31 });
    const firstParticipant = await addSelfParticipant(first.id);
    const secondParticipant = await addSelfParticipant(second.id);
    const small = event.categories["Petite catégorie"]!;

    // The second person opens their form while the seat is still free…
    const secondToken = mintAccessToken(second.id);
    const secondFile = await createDraft(secondToken, event.id, secondParticipant, small);
    // …and the first person takes it.
    const firstToken = mintAccessToken(first.id);
    const firstFile = await createDraft(firstToken, event.id, firstParticipant, small);
    expect((await reservePlace(firstToken, firstFile)).body[0]).toMatchObject({ ok: true });

    await signInByPhone(page, second);
    await page.goto(`/inscriptions/${secondFile}`);
    await acceptRules(page).check();
    await page.getByRole("button", { name: t.file.reserveOnline }).click();
    await expect(main(page).getByRole("alert")).toContainText(t.codes.PLACE_INDISPONIBLE);
    await expect(page.getByRole("link", { name: t.start.chooseAnother })).toBeVisible();
    await expectSound(page);
    expect((await filesOf(event.id)).find((f) => f.id === secondFile)?.status).toBe("draft");

    // The start screen shows the full category as full, marks the file in progress, and offers the other one.
    await page.getByRole("link", { name: t.start.chooseAnother }).click();
    await expect(page.getByRole("heading", { level: 1, name: t.start.title })).toBeVisible();
    await expect(page.getByRole("radio", { name: /Petite catégorie/ })).toBeDisabled();
    await expect(main(page)).toContainText(t.start.full);
    await expectSound(page);
    await page.getByRole("radio", { name: /Catégorie ouverte/ }).check();
    await page.getByRole("button", { name: t.start.submit }).click();

    // The same file moved (no second file), at the price of the new category, and the seat can be held there.
    await expect(page).toHaveURL(new RegExp(`/inscriptions/${secondFile}$`));
    await expect(main(page)).toContainText(formatFcfa(3000));
    await acceptRules(page).check();
    await page.getByRole("button", { name: t.file.reserveOnline }).click();
    await expect(page.getByRole("heading", { name: t.hold.onlineTitle })).toBeVisible({ timeout: 20_000 });
    const files = await filesOf(event.id);
    expect(files).toHaveLength(2);
    expect(files.find((f) => f.id === secondFile)).toMatchObject({
      status: "pending_payment",
      amount_fcfa: 3000,
      category_id: event.categories["Catégorie ouverte"],
    });
  });

  test("an answer lost on the way: the retry reaches the same seat, never a second one", async ({ page }) => {
    const event = await createOpenEvent([{ label: "Adultes", ageMin: 18, ageMax: 40, quota: 1, priceFcfa: 2000 }]);
    const account = await createAccount({ age: 30 });
    const participant = await addSelfParticipant(account.id);
    const registrationId = await createDraft(
      mintAccessToken(account.id),
      event.id,
      participant,
      event.categories["Adultes"]!,
    );
    await signInByPhone(page, account);
    await page.goto(`/inscriptions/${registrationId}`);
    await acceptRules(page).check();

    // The server does its work, then the answer never arrives (a phone going through a tunnel): once.
    let dropped = 0;
    await page.route(`**/inscriptions/${registrationId}`, async (route) => {
      const request = route.request();
      if (dropped === 0 && request.method() === "POST" && request.headers()["next-action"]) {
        dropped += 1;
        await route.fetch();
        await route.abort("connectionreset");
        return;
      }
      await route.continue();
    });
    await page.getByRole("button", { name: t.file.reserveOnline }).click();
    await expect(page.getByRole("heading", { name: t.hold.onlineTitle })).toBeVisible({ timeout: 30_000 });
    expect(dropped).toBe(1);

    // One file, one hold, one move in the history, and a one-seat category is held by this person only.
    const files = await filesOf(event.id);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({ status: "pending_payment" });
    expect((await historyOf(registrationId)).filter((s) => s === "pending_payment")).toHaveLength(1);
    await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
  });
});
