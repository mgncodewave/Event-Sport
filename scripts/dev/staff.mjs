#!/usr/bin/env node
/**
 * Crée (ou retrouve) un compte du personnel LOCAL pour tester l'espace /staff.
 * Réservé à la base locale : la clé de service vient de `supabase status`, jamais d'un projet en ligne.
 *
 *   pnpm dev:staff                                   gestionnaire d'événement de l'organisation « Exemple »
 *   pnpm dev:staff -- --role platform_admin
 *   pnpm dev:staff -- --email moi@exemple.test --password "MotDePasse-Long-12"
 */
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { localSupabase } from "./lib.mjs";

const ROLES = ["event_manager", "platform_admin", "finance", "document_verifier", "communication"];
// Organisation « Exemple : Organisation Events Sporting » de supabase/seed.sql.
const ORGANIZATION_ID = "00000000-0000-4000-8000-000000000241";

function option(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index > -1 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

const email = option("email", "gestionnaire@exemple.test").toLowerCase();
const role = option("role", "event_manager");
const generated = !process.argv.includes("--password");
const password = option("password", `${randomBytes(12).toString("base64url")}-Aa1`);
if (!ROLES.includes(role)) {
  console.error(`Rôle inconnu. Choisissez parmi : ${ROLES.join(", ")}.`);
  process.exit(1);
}

let keys;
try {
  keys = localSupabase();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
if (!/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(keys.url)) {
  console.error("Refus : ce script ne travaille que sur la base Supabase locale.");
  process.exit(1);
}
const admin = createClient(keys.url, keys.serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

let userId;
const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (created.error) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 200 });
  const existing = data?.users.find((user) => user.email === email);
  if (!existing) {
    console.error(`Création impossible : ${created.error.message}`);
    process.exit(1);
  }
  userId = existing.id;
  if (!generated) await admin.auth.admin.updateUserById(userId, { password });
  console.info("Le compte existait déjà : il est conservé.");
} else {
  userId = created.data.user.id;
}

await admin
  .from("profiles")
  .update({ first_name: option("first", "Compte"), last_name: option("last", "Exemple") })
  .eq("id", userId);

const grant = await admin
  .from("members")
  .insert({ organization_id: ORGANIZATION_ID, profile_id: userId, role, event_id: null });
if (grant.error && grant.error.code !== "23505") {
  console.error(`Rôle non attribué : ${grant.error.message}`);
  process.exit(1);
}

console.info(`
Compte du personnel prêt (base locale uniquement)
  Rôle         : ${role} (toute l'organisation « Exemple : Organisation Events Sporting »)
  E-mail       : ${email}
  Mot de passe : ${generated && created.error ? "(inchangé)" : password}

Connexion : http://127.0.0.1:3000/staff/connexion
Au premier passage, un QR code s'affiche : scannez-le avec Google Authenticator (ou Microsoft Authenticator),
ou copiez la clé affichée dessous et exécutez  pnpm dev:totp <clé>  pour obtenir le code à 6 chiffres.
`);
