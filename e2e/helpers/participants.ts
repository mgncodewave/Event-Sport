import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { sql } from "./documents";
import { adminClient, ORGANIZATION_ID } from "./staff";

/*
 * Data and sessions for the registration tests (P05). Everything here talks to the LOCAL Supabase stack only
 * (adminClient refuses any other address) and leaves its data behind: the stack of the CI job is thrown away,
 * and every name below is unique, so a second run on a developer's machine does not collide with the first.
 */

/** "YYYY-MM-DD" of a day `years` years and `months` months before today (a birthday that stays valid for weeks). */
export function birthDateAgo(years: number, months = 3): string {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - months);
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

/** A Gabonese mobile number as typed in the field: 8 digits starting with 6, never reused. */
export function uniqueNational(): string {
  return `6${String(randomBytes(4).readUInt32BE() % 10_000_000).padStart(7, "0")}`;
}

export interface Account {
  id: string;
  /** What is typed in the "+241" field. */
  national: string;
  firstName: string;
  lastName: string;
}

/** An account that exists before anyone signs in, with a complete profile (name, birth date, sex). */
export async function createAccount(
  options: {
    firstName?: string;
    lastName?: string;
    /** Years of age today; the birthday is three months back so that the age is stable for the whole run. */
    age?: number;
    sex?: "male" | "female";
    /** Creates the participant row of the person themself (the screen does it on first visit otherwise). */
    withSelfParticipant?: boolean;
  } = {},
): Promise<Account> {
  const admin = adminClient();
  const national = uniqueNational();
  const suffix = randomBytes(3).toString("hex");
  const firstName = options.firstName ?? "Exemple";
  const lastName = options.lastName ?? `Test${suffix}`;
  const created = await admin.auth.admin.createUser({ phone: `241${national}`, phone_confirm: true });
  if (created.error || !created.data.user) throw new Error(`createUser failed: ${created.error?.message}`);
  const id = created.data.user.id;
  const profile = await admin
    .from("profiles")
    .update({
      first_name: firstName,
      last_name: lastName,
      birth_date: birthDateAgo(options.age ?? 30),
      sex: options.sex ?? "male",
    })
    .eq("id", id);
  if (profile.error) throw new Error(`profile not completed: ${profile.error.message}`);
  if (options.withSelfParticipant) await addSelfParticipant(id);
  return { id, national, firstName, lastName };
}

/** The row the screen creates on the first visit (ensure_self_participant), for tests that need its id first. */
export async function addSelfParticipant(accountId: string): Promise<string> {
  const admin = adminClient();
  const { data: profile, error } = await admin
    .from("profiles")
    .select("first_name, last_name, birth_date, sex")
    .eq("id", accountId)
    .single();
  if (error || !profile) throw new Error(`profile unreadable: ${error?.message}`);
  const inserted = await admin
    .from("participants")
    .insert({
      account_id: accountId,
      profile_id: accountId,
      first_name: profile.first_name,
      last_name: profile.last_name,
      birth_date: profile.birth_date,
      sex: profile.sex,
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) throw new Error(`participant not created: ${inserted.error?.message}`);
  return inserted.data.id as string;
}

/** A child of the account, linked to it as the screen does (the link is "to verify" until P06). */
export async function addChild(
  parent: Account,
  options: { firstName?: string; age?: number; sex?: "male" | "female" } = {},
): Promise<{ id: string; firstName: string; lastName: string }> {
  const admin = adminClient();
  const firstName = options.firstName ?? "Enfant";
  const inserted = await admin
    .from("participants")
    .insert({
      account_id: parent.id,
      first_name: firstName,
      last_name: parent.lastName,
      birth_date: birthDateAgo(options.age ?? 11),
      sex: options.sex ?? "female",
    })
    .select("id")
    .single();
  if (inserted.error || !inserted.data) throw new Error(`child not created: ${inserted.error?.message}`);
  const link = await admin.from("guardian_links").insert({
    guardian_id: parent.id,
    participant_id: inserted.data.id,
    relationship: "mother",
    consent_at: new Date().toISOString(),
  });
  if (link.error) throw new Error(`guardian link not created: ${link.error.message}`);
  return { id: inserted.data.id as string, firstName, lastName: parent.lastName };
}

export interface CategorySpec {
  label: string;
  ageMin: number;
  ageMax: number | null;
  quota: number;
  priceFcfa: number;
}

export interface OpenEvent {
  id: string;
  slug: string;
  name: string;
  rulesId: string;
  /** Category ids by label. */
  categories: Record<string, string>;
}

/** A public event whose registrations are open, in the organisation of the seed, with the given categories. */
export async function createOpenEvent(
  categories: CategorySpec[],
  options: {
    cashHoldHours?: number;
    /** Papers asked of every category, by type (identity for everybody, parental_authorization for minors only). */
    requiredDocuments?: {
      type: "identity" | "parental_authorization" | "medical_certificate" | "photo";
      appliesTo?: "all" | "minors";
    }[];
  } = {},
): Promise<OpenEvent> {
  const admin = adminClient();
  const suffix = randomBytes(4).toString("hex");
  const slug = `e2e-inscription-${suffix}`;
  const name = `Exemple : Tournoi ${suffix}`;
  const day = 86_400_000;
  const event = await admin
    .from("events")
    .insert({
      organization_id: ORGANIZATION_ID,
      name,
      slug,
      sport: "Football",
      venue: "Exemple : stade de démonstration, Libreville",
      registration_opens_at: new Date(Date.now() - day).toISOString(),
      registration_closes_at: new Date(Date.now() + 5 * day).toISOString(),
      ...(options.cashHoldHours ? { cash_hold_hours: options.cashHoldHours } : {}),
    })
    .select("id")
    .single();
  if (event.error || !event.data) throw new Error(`event not created: ${event.error?.message}`);
  const eventId = event.data.id as string;

  const session = await admin.from("event_sessions").insert({
    event_id: eventId,
    name: "Samedi",
    // After every event of the seed (30 and 31 days away): the home page lists "the next events" by date and a test
    // event that sorted before them would push the seed ones out of that list.
    starts_at: new Date(Date.now() + 60 * day).toISOString(),
    ends_at: new Date(Date.now() + 60 * day + 6 * 3_600_000).toISOString(),
  });
  if (session.error) throw new Error(`session not created: ${session.error.message}`);

  const created = await admin
    .from("categories")
    .insert(
      categories.map((c, position) => ({
        event_id: eventId,
        label: c.label,
        age_min: c.ageMin,
        age_max: c.ageMax,
        quota: c.quota,
        price_fcfa: c.priceFcfa,
        position,
      })),
    )
    .select("id, label");
  if (created.error || !created.data) throw new Error(`categories not created: ${created.error?.message}`);

  if (options.requiredDocuments?.length) {
    const asked = await admin.from("required_documents").insert(
      created.data.flatMap((category) =>
        options.requiredDocuments!.map((document) => ({
          event_id: eventId,
          category_id: category.id,
          type: document.type,
          applies_to: document.appliesTo ?? "all",
        })),
      ),
    );
    if (asked.error) throw new Error(`required documents not created: ${asked.error.message}`);
  }

  const rules = await admin
    .from("event_rules")
    .insert({ event_id: eventId, version: 1, body: "Exemple : règlement fictif de l’événement.", is_active: true })
    .select("id")
    .single();
  if (rules.error || !rules.data) throw new Error(`rules not created: ${rules.error?.message}`);

  const published = await admin.from("events").update({ status: "public" }).eq("id", eventId);
  if (published.error) throw new Error(`event not published: ${published.error.message}`);

  return {
    id: eventId,
    slug,
    name,
    rulesId: rules.data.id as string,
    categories: Object.fromEntries(created.data.map((c) => [c.label as string, c.id as string])),
  };
}

/* ------------------------------------------------------------------ signing in through the real screens */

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

/** The SMS code login of S04, as a person does it: number, code received (mock inbox), validate. */
export async function signInByPhone(page: Page, account: Account) {
  await page.goto("/connexion");
  await page.getByRole("textbox", { name: /Ton numéro de téléphone/ }).fill(account.national);
  // Every test signs in from the same address: past 20 codes in an hour the real per-IP limit (doc 09 §6.1) refuses
  // the next ones. The limit itself stays on; only this suite's counter for that rule starts again.
  await sql("delete from private.rate_limits where rule = 'otp_ip_1h'");
  await page.getByRole("button", { name: "Recevoir mon code" }).click();
  const code = await readCode(page, account.national);
  await page.getByRole("textbox", { name: "Code à 6 chiffres" }).fill(code);
  await page.getByRole("button", { name: "Valider" }).click();
  await expect(page).not.toHaveURL(/\/connexion/, { timeout: 15_000 });
}

/* ------------------------------------------------------------------ the HTTP API, as a signed-in account */

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing: these tests need the local Supabase stack.`);
  return value;
}

/** The documented default of the local stack; the CI job may override it with the real value of `supabase status`. */
const LOCAL_JWT_SECRET = "super-secret-jwt-token-with-at-least-32-characters-long";

/**
 * The secret that signs the sessions of the LOCAL stack. The service-role key is signed with it, so it is checked
 * against that key: a wrong secret fails here, with a clear message, instead of as 200 mysterious 401 answers.
 */
function jwtSecret(): string {
  const secret = process.env.SUPABASE_JWT_SECRET ?? process.env.JWT_SECRET ?? LOCAL_JWT_SECRET;
  const [header, payload, signature] = env("SUPABASE_SERVICE_ROLE_KEY").split(".");
  const expected = createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
  if (expected !== signature) {
    throw new Error(
      "The local JWT secret does not match the service-role key (signing keys other than HS256?): " +
        "set SUPABASE_JWT_SECRET from `supabase status -o env`.",
    );
  }
  return secret;
}

/** A session token for a user of the local stack, signed like the ones the Auth service issues (15 minutes). */
export function mintAccessToken(userId: string, aal: "aal1" | "aal2" = "aal1"): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: "HS256", typ: "JWT" });
  const payload = encode({
    iss: `${env("NEXT_PUBLIC_SUPABASE_URL")}/auth/v1`,
    aud: "authenticated",
    role: "authenticated",
    sub: userId,
    aal,
    session_id: randomUUID(),
    is_anonymous: false,
    iat: now,
    exp: now + 900,
  });
  const signature = createHmac("sha256", jwtSecret()).update(`${header}.${payload}`).digest("base64url");
  return `${header}.${payload}.${signature}`;
}

export interface ApiAnswer<T = unknown> {
  status: number;
  body: T;
}

/** One call to the REST API of the stack as the owner of `token` (the same path the browser takes). */
export async function api<T = unknown>(
  token: string,
  method: "GET" | "POST" | "PATCH",
  path: string,
  body?: unknown,
): Promise<ApiAnswer<T>> {
  const response = await fetch(`${env("NEXT_PUBLIC_SUPABASE_URL")}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: env("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: response.status, body: parsed as T };
}

export interface ReserveRow {
  ok: boolean;
  code: string;
  action: string | null;
  reserved_until: string | null;
}

/** Same steps as the form: a draft for the person and the category, the acceptances, then the seat (rpc answer). */
export async function createDraft(
  token: string,
  eventId: string,
  participantId: string,
  categoryId: string,
  options: { consentParticipation?: boolean } = {},
): Promise<string> {
  const created = await api<string>(token, "POST", "rpc/create_registration", {
    p_event_id: eventId,
    p_participant_id: participantId,
    p_category_id: categoryId,
  });
  if (created.status !== 200 || typeof created.body !== "string") {
    throw new Error(`create_registration answered ${created.status}: ${JSON.stringify(created.body)}`);
  }
  const saved = await api(token, "POST", "rpc/save_registration_draft", {
    p_registration_id: created.body,
    p_category_id: categoryId,
    p_accept_rules: true,
    p_consent_participation: options.consentParticipation ?? false,
    p_consent_image: false,
    p_consent_health: false,
    p_health_info: null,
  });
  if (saved.status >= 300)
    throw new Error(`save_registration_draft answered ${saved.status}: ${JSON.stringify(saved.body)}`);
  return created.body;
}

export async function reservePlace(
  token: string,
  registrationId: string,
  cash = false,
): Promise<ApiAnswer<ReserveRow[]>> {
  return api<ReserveRow[]>(token, "POST", "rpc/reserve_place", { p_registration_id: registrationId, p_cash: cash });
}

/** Runs `task` on every item, at most `limit` at a time (setup of hundreds of accounts without flooding the stack). */
export async function inBatches<T, R>(
  items: T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await task(items[index]!, index);
      }
    }),
  );
  return results;
}
