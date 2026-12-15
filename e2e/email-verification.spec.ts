import { randomBytes } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoSeriousA11yViolations as expectNoA11yViolations } from "./a11y";
import { sql } from "./helpers/documents";
import { api, mintAccessToken } from "./helpers/participants";
import { adminClient, createStaff, ORGANIZATION_ID, SEED_EVENT_ID, staffSignIn } from "./helpers/staff";

/**
 * E3: an organizer acts only with a verified e-mail address (sign-up, link, resend, direct API calls, enumeration).
 * Runs against the local stack with "enable_confirmations" on and the mock e-mail provider.
 */
test.skip(!process.env.E2E_SUPABASE, "needs the local Supabase stack (E2E_SUPABASE=1)");
test.describe.configure({ mode: "serial" });

const VERIFY = "/staff/connexion/verifier-email";
const unique = () => `orga-${Date.now()}-${randomBytes(3).toString("hex")}@exemple.test`;
const password = () => `${randomBytes(12).toString("base64url")}-Aa1`;

async function linkFor(request: APIRequestContext, email: string): Promise<string> {
  let link = "";
  await expect(async () => {
    const inbox = await request.get(`/api/dev/email?email=${encodeURIComponent(email)}`);
    const messages = ((await inbox.json()) as { messages: { subject: string; text: string }[] }).messages;
    const mail = messages.find((m) => m.subject === "Confirmez votre adresse e-mail");
    link = mail?.text.match(/https?:\/\/\S+\/auth\/confirm\?\S+/)?.[0] ?? "";
    expect(link).not.toBe("");
  }).toPass({ timeout: 15_000 });
  // The link names the app address of the server; open it on the address the tests use.
  const url = new URL(link);
  return `${url.pathname}${url.search}`;
}

test.beforeAll(async () => {
  await sql("delete from private.rate_limits where rule like 'email_link%'");
});

test("sign-up, blocked until the address is verified, then approved and signed in", async ({ page, browser }) => {
  const email = unique();
  const secret = password();
  const club = `Club E2E ${randomBytes(3).toString("hex")}`;
  await page.goto("/organisateur/inscription");
  await expectNoA11yViolations(page);
  await page.getByLabel(/^Prénom/).fill("Awa");
  await page.getByLabel(/^Nom$|^Nom \*/).fill("Exemple");
  await page.getByLabel(/^Nom du club/).fill(club);
  await page.getByLabel(/^Adresse e-mail professionnelle/).fill(email);
  await page.getByLabel(/^Mot de passe/).fill(secret);
  await page.getByRole("button", { name: "Envoyer ma demande" }).click();

  await expect(page).toHaveURL(new RegExp(`${VERIFY}$`));
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByRole("button", { name: /Renvoyer le lien \(dans \d+ s\)/ })).toBeDisabled();
  await expectNoA11yViolations(page);

  // Blocked: no password sign-in while the address is unconfirmed, and no application reaches the admins.
  const [application] = await sql<{ id: string; admins_notified_at: string | null }>(
    "select a.id, a.admins_notified_at from public.organizer_applications a join public.profiles p on p.id = a.profile_id where p.email = $1",
    [email],
  );
  expect(application?.admins_notified_at).toBeNull();
  const refused = await page.request.post("/api/auth/staff/password", { data: { email, password: secret } });
  expect(refused.status()).toBeGreaterThanOrEqual(400);

  // The link, opened on another device (no PKCE proof needed): verified, application handed to the admins.
  const link = await linkFor(page.request, email);
  const other = await browser.newContext();
  const phone = await other.newPage();
  await phone.goto(link);
  await expect(phone).toHaveURL(new RegExp(`${VERIFY}\\?etat=verifie$`));
  await expect(phone.getByRole("status").filter({ hasText: "Adresse e-mail vérifiée." })).toBeVisible();
  await expect(phone.getByText(/Votre demande d’espace organisateur est transmise/)).toBeVisible();
  const [notified] = await sql<{ admins_notified_at: string | null }>(
    "select admins_notified_at from public.organizer_applications where id = $1",
    [application!.id],
  );
  expect(notified?.admins_notified_at).not.toBeNull();

  // The same link again: refused (already used), the screen says so.
  const stranger = await browser.newContext();
  const used = await stranger.newPage();
  await used.goto(link);
  await expect(used).toHaveURL(new RegExp(`${VERIFY}\\?lien=invalide$`));
  await expect(used.getByText("Ce lien a expiré ou a déjà servi.", { exact: false })).toBeVisible();
  await stranger.close();
  await other.close();

  // A platform admin accepts: the organization is created and the applicant becomes its manager.
  const admin = await createStaff("platform_admin");
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await staffSignIn(adminPage, admin, "/staff/administration/organisateurs");
  const card = adminPage.getByRole("group", { name: `Décider de la demande de ${club}` });
  await expectNoA11yViolations(adminPage);
  await card.getByRole("button", { name: "Accepter" }).click();
  await expect(adminPage.getByText(club)).toHaveCount(0, { timeout: 15_000 });
  await adminContext.close();

  // Verified first, then the second factor: the organizer reaches the staff space.
  await staffSignIn(page, { id: "", email, password: secret }, "/staff");
});

test("a link that expired or was tampered with is refused with a way out", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=0000000000000000000000000000000000000000&type=signup&espace=organisateur");
  await expect(page).toHaveURL(new RegExp(`${VERIFY}\\?lien=invalide$`));
  await expect(page.getByText("Ce lien a expiré ou a déjà servi.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /Renvoyer le lien/ })).toBeVisible();
});

test("resending is limited per address, with the same answer for an unknown address", async ({ request }) => {
  const email = unique();
  const first = await request.post("/api/auth/email/renvoyer", { data: { email } });
  expect(first.status()).toBe(200);
  const second = await request.post("/api/auth/email/renvoyer", { data: { email } });
  expect(second.status()).toBe(429);
});

test("sign-up answers the same, in content and time, for a known and an unknown address", async ({ request }) => {
  const known = await createStaff("event_manager");
  const body = (email: string) => ({
    firstName: "Test",
    lastName: "Exemple",
    organizationName: "Club Enumeration",
    email,
    password: password(),
  });
  const timed = async (email: string) => {
    const start = Date.now();
    const response = await request.post("/api/organisateurs/inscription", { data: body(email) });
    return { status: response.status(), text: await response.text(), ms: Date.now() - start };
  };
  const a = await timed(known.email);
  const b = await timed(unique());
  expect(a.status).toBe(200);
  expect(b.status).toBe(a.status);
  expect(b.text).toBe(a.text);
  expect(Math.abs(a.ms - b.ms)).toBeLessThan(600);
});

test("an organizer without a verified address cannot act, even calling the API by hand", async ({ page }) => {
  // REST API of the database, as the account itself (aal2 token): no role, no event.
  const client = adminClient();
  const email = unique();
  const created = await client.auth.admin.createUser({ email, password: password(), email_confirm: false });
  const id = created.data.user!.id;
  await sql("insert into public.members (organization_id, profile_id, role) values ($1, $2, 'event_manager')", [
    ORGANIZATION_ID,
    id,
  ]);
  const token = mintAccessToken(id, "aal2");
  expect((await api<unknown[]>(token, "POST", "rpc/my_roles", {})).body).toEqual([]);
  const insert = await api(token, "POST", "events", {
    organization_id: ORGANIZATION_ID,
    name: "Interdit",
    sport: "athletisme",
    slug: `interdit-${Date.now()}`,
  });
  expect(insert.status).toBe(403);

  // The application, with a real session (password + TOTP) whose address then loses its verification.
  const manager = await createStaff("event_manager");
  await staffSignIn(page, manager, "/staff");
  await sql("update auth.users set email_confirmed_at = null where id = $1", [manager.id]);
  const exported = await page.request.get(`/api/exports/statistiques?evenement=${SEED_EVENT_ID}`);
  expect(exported.status()).toBe(403);
  const gated = await page.request.get("/api/staff/evenements", { maxRedirects: 0 });
  expect(gated.status()).toBe(403);
  await page.goto("/staff");
  await expect(page).toHaveURL(new RegExp(`${VERIFY}$`));
  await expect(page.getByRole("heading", { name: "Vérifiez votre adresse e-mail" })).toBeVisible();
});
