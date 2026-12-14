import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";
import { totp } from "./totp";

/** Organisation and event of supabase/seed.sql (local and CI data only). */
export const ORGANIZATION_ID = "00000000-0000-4000-8000-000000000241";
export const SEED_EVENT_ID = "00000000-0000-4000-8000-0000000e0001";

export interface StaffAccount {
  id: string;
  email: string;
  password: string;
}

/** Service-role client of the LOCAL stack (refuses any other address). Shared by the helpers that prepare data. */
export function adminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key || !/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
    throw new Error("These tests need the LOCAL Supabase stack (E2E_SUPABASE=1 and its keys in the environment).");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Creates a staff account on the local stack: organisation-wide, or limited to one event. */
export async function createStaff(
  role: "event_manager" | "platform_admin" | "document_verifier" | "finance" | "door_agent" = "event_manager",
  options: { eventId?: string; verifiedEmail?: boolean } = {},
): Promise<StaffAccount> {
  const admin = adminClient();
  const email = `staff-${Date.now()}-${randomBytes(3).toString("hex")}@exemple.test`;
  const password = `${randomBytes(12).toString("base64url")}-Aa1`;
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: options.verifiedEmail ?? true,
  });
  if (created.error || !created.data.user) throw new Error(`createUser failed: ${created.error?.message}`);
  const id = created.data.user.id;
  await admin.from("profiles").update({ first_name: "Compte", last_name: "Exemple" }).eq("id", id);
  const expiresAt = options.eventId ? new Date(Date.now() + 30 * 86_400_000).toISOString() : null;
  const grant = await admin.from("members").insert({
    organization_id: ORGANIZATION_ID,
    profile_id: id,
    role,
    event_id: options.eventId ?? null,
    expires_at: expiresAt,
  });
  if (grant.error) throw new Error(`role not granted: ${grant.error.message}`);
  return { id, email, password };
}

/** Signs in through the real screens: password, then enrols the authenticator on first use and enters its code. */
export async function staffSignIn(page: Page, account: StaffAccount, next = "/staff") {
  await page.goto(`/staff/connexion?suite=${encodeURIComponent(next)}`);
  await page.getByLabel(/^Adresse e-mail/).fill(account.email);
  await page.getByLabel(/^Mot de passe/).fill(account.password);
  await page.getByRole("button", { name: "Continuer" }).click();

  const secretNode = page.locator("form code");
  await expect(secretNode).toBeVisible({ timeout: 15_000 });
  const secret = (await secretNode.textContent())?.trim() ?? "";
  expect(secret).not.toBe("");
  // The QR code must really be drawn (a broken image only shows its alternative text; people scan it with a phone).
  const qr = page.getByRole("img", { name: /^QR code/ });
  await expect(qr).toBeVisible();
  await expect
    .poll(() => qr.evaluate((img: HTMLImageElement) => img.naturalWidth), { timeout: 10_000 })
    .toBeGreaterThan(0);
  await page.getByLabel(/^Code à 6 chiffres/).fill(totp(secret));
  await page.getByRole("button", { name: "Valider" }).click();

  await expect(page.getByRole("heading", { name: "Vos codes de secours" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "J’ai mis mes codes en lieu sûr" }).click();
  await expect(page).toHaveURL(new RegExp(`${next.replace(/[/?.]/g, "\\$&")}$`));
}
