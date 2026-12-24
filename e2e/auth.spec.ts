import { expect, test, type Page } from "@playwright/test";
import { expectNoSeriousA11yViolations } from "./a11y";

test.describe("P02 S04 connexion (without backend)", () => {
  test("S04 renders, checks the number on the device and passes axe", async ({ page }) => {
    await page.goto("/connexion");
    await expect(page.getByRole("heading", { level: 1, name: "Mon compte" })).toBeVisible();
    await page.getByRole("textbox", { name: /Ton numéro de téléphone/ }).fill("123");
    await page.getByRole("button", { name: "Recevoir mon code" }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(/Entre un numéro à 8 chiffres/);
    await expectNoSeriousA11yViolations(page);
  });

  test("the profile requires a session", async ({ page }) => {
    await page.goto("/profil");
    await expect(page).toHaveURL(/\/connexion\?suite=%2Fprofil|\/connexion\?suite=\/profil/);
  });

  test("the staff console requires a session and its login page passes axe", async ({ page }) => {
    await page.goto("/staff");
    await expect(page).toHaveURL(/\/staff\/connexion\?raison=connexion/);
    await expect(page.locator("main").getByRole("status")).toHaveText(/Connectez-vous/);
    await expectNoSeriousA11yViolations(page);
  });

  test("staff API answers 401 without a session", async ({ request }) => {
    const response = await request.get("/api/staff/anything");
    expect(response.status()).toBe(401);
  });

  test("the send-SMS hook refuses unsigned calls", async ({ request }) => {
    const response = await request.post("/api/hooks/send-sms", {
      data: { user: { phone: "24162000001" }, sms: { otp: "123456" } },
    });
    expect(response.status()).toBe(401);
  });
});

test.describe("sign-in forms without JavaScript (script blocked or not loaded yet)", () => {
  test.use({ javaScriptEnabled: false });

  test("a password never ends up in the address bar", async ({ page }) => {
    await page.goto("/staff/connexion");
    await page.getByLabel(/^Adresse e-mail/).fill("personne@exemple.test");
    await page.getByLabel(/^Mot de passe/).fill("secret-qui-ne-doit-pas-fuiter");
    await page.getByRole("button", { name: "Continuer" }).click();
    await page.waitForLoadState("load");
    expect(page.url()).not.toContain("secret-qui-ne-doit-pas-fuiter");
    expect(page.url()).not.toContain("password=");
    expect(page.url()).not.toContain("personne%40exemple.test");
  });

  test("the phone number is not sent in the address bar either", async ({ page }) => {
    await page.goto("/connexion");
    await page.getByRole("textbox", { name: /Ton numéro de téléphone/ }).fill("62123456");
    await page.getByRole("button", { name: "Recevoir mon code" }).click();
    await page.waitForLoadState("load");
    expect(page.url()).not.toContain("62123456");
  });
});

/* ------------------------------------------------------------------ with the local Supabase stack */

const uniquePhone = () => `6${String(Date.now()).slice(-7)}`;

async function readCode(page: Page, phone: string): Promise<string> {
  let code = "";
  await expect(async () => {
    const response = await page.request.get(`/api/dev/sms?phone=${phone}`);
    const { messages } = (await response.json()) as { messages: { body: string }[] };
    code = /(\d{6})/.exec(messages[0]?.body ?? "")?.[1] ?? "";
    expect(code).toMatch(/^\d{6}$/);
  }).toPass({ timeout: 10_000 });
  return code;
}

async function signIn(page: Page, phone: string) {
  await page.goto("/connexion");
  await page.getByRole("textbox", { name: /Ton numéro de téléphone/ }).fill(phone);
  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  const code = await readCode(page, phone);
  await page.getByRole("textbox", { name: "Code à 6 chiffres" }).fill(code);
  await page.getByRole("button", { name: "Valider" }).click();
}

test.describe("P02 parcours avec Supabase @supabase", () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== "android-360", "Full flows run once, on the phone profile");
  });

  test("a wrong code is refused and the SMS holds no link", async ({ page }) => {
    const phone = uniquePhone();
    await page.goto("/connexion");
    await page.getByRole("textbox", { name: /Ton numéro de téléphone/ }).fill(phone);
    await page.getByRole("button", { name: "Recevoir mon code" }).click();
    const code = await readCode(page, phone);
    const wrong = code === "000000" ? "111111" : "000000";
    await page.getByRole("textbox", { name: "Code à 6 chiffres" }).fill(wrong);
    await page.getByRole("button", { name: "Valider" }).click();
    await expect(page.locator("main").getByRole("alert")).toHaveText(/Code incorrect ou expiré/);
    const sms = (await (await page.request.get(`/api/dev/sms?phone=${phone}`)).json()) as {
      messages: { body: string }[];
    };
    expect(sms.messages[0]?.body).not.toMatch(/https?:/);
  });

  test("sign up by phone, complete the profile, add a child, sign out", async ({ page }) => {
    const phone = uniquePhone();
    await signIn(page, phone);
    await expect(page).toHaveURL(/\/profil\?etape=identite/);
    await expect(page.locator("main").getByRole("status").first()).toHaveText(/Complète ton profil/);
    await expectNoSeriousA11yViolations(page);

    const identity = page.locator("section", { has: page.getByRole("heading", { name: "Mes informations" }) });
    await identity.getByRole("textbox", { name: /Prénom/ }).fill("Exemple");
    await identity.getByRole("textbox", { name: /^Nom \(/ }).fill("Parent");
    await identity.getByLabel(/Date de naissance/).fill("1990-04-12");
    await identity.getByRole("radio", { name: "Féminin" }).click();
    await identity.getByRole("button", { name: "Enregistrer" }).click();
    await expect(identity.getByRole("status")).toHaveText("Profil enregistré.");

    const children = page.locator("section", { has: page.getByRole("heading", { name: "Mes enfants" }) });
    await children.getByText("Ajouter un enfant", { exact: true }).click();
    await children.getByRole("textbox", { name: /Prénom de l’enfant/ }).fill("Exemple");
    await children.getByRole("textbox", { name: /Nom de l’enfant/ }).fill("Enfant");
    await children.getByLabel(/Date de naissance de l’enfant/).fill("2014-06-01");
    await children.getByRole("radio", { name: "Masculin" }).click();
    await children.getByRole("radio", { name: "Mère" }).click();
    await children.getByRole("checkbox").click();
    await children.getByRole("button", { name: "Enregistrer l’enfant" }).click();
    await expect(children.getByRole("status")).toHaveText(/Enfant ajouté/);
    await expect(children.getByText("Lien à vérifier")).toBeVisible();
    await expectNoSeriousA11yViolations(page);

    await page.getByRole("button", { name: "Se déconnecter", exact: true }).click();
    await expect(page).toHaveURL(/\/$/);
    await page.goto("/profil");
    await expect(page).toHaveURL(/\/connexion/);
  });

  test("sign up by e-mail: the designed e-mail carries the code and opens the account", async ({ page }) => {
    const email = `e2e-${Date.now()}@exemple.test`;
    const inboxUrl = `/api/dev/email?email=${encodeURIComponent(email)}`;
    await page.goto("/connexion?mode=inscription");
    await page.getByText("Par e-mail", { exact: true }).click();
    await page.getByRole("textbox", { name: /Ton adresse e-mail/ }).fill(email);
    await page.getByRole("button", { name: /Créer mon compte/ }).click();
    let subject = "";
    await expect(async () => {
      const inbox = await page.request.get(inboxUrl);
      subject = ((await inbox.json()) as { messages: { subject: string }[] }).messages[0]?.subject ?? "";
      expect(subject).toMatch(/^\d{6} est ton code Events Sporting$/);
    }).toPass({ timeout: 15_000 });
    const html = await (await page.request.get(`${inboxUrl}&voir=1`)).text();
    expect(html).toContain("Ne communique jamais ce code");
    await page.getByRole("textbox", { name: "Code à 6 chiffres" }).fill(subject.slice(0, 6));
    await page.getByRole("button", { name: "Valider" }).click();
    await expect(page).toHaveURL(/\/profil\?etape=identite/);
  });

  test("an adult cannot be added as a child", async ({ page }) => {
    await signIn(page, uniquePhone());
    const identity = page.locator("section", { has: page.getByRole("heading", { name: "Mes informations" }) });
    await identity.getByRole("textbox", { name: /Prénom/ }).fill("Exemple");
    await identity.getByRole("textbox", { name: /^Nom \(/ }).fill("Parent");
    await identity.getByLabel(/Date de naissance/).fill("1985-01-01");
    await identity.getByRole("radio", { name: "Masculin" }).click();
    await identity.getByRole("button", { name: "Enregistrer" }).click();
    await expect(identity.getByRole("status")).toHaveText("Profil enregistré.");

    const children = page.locator("section", { has: page.getByRole("heading", { name: "Mes enfants" }) });
    await children.getByText("Ajouter un enfant", { exact: true }).click();
    await children.getByRole("textbox", { name: /Prénom de l’enfant/ }).fill("Exemple");
    await children.getByRole("textbox", { name: /Nom de l’enfant/ }).fill("Majeur");
    await children.getByLabel(/Date de naissance de l’enfant/).fill("2000-01-01");
    await children.getByRole("radio", { name: "Masculin" }).click();
    await children.getByRole("radio", { name: "Père" }).click();
    await children.getByRole("checkbox").click();
    await children.getByRole("button", { name: "Enregistrer l’enfant" }).click();
    await expect(children.getByRole("alert").first()).toHaveText(/majeure/);
  });
});
