#!/usr/bin/env node
/**
 * Prépare le développement local (Windows, macOS, Linux). Aucune valeur secrète réelle :
 * les clés viennent de la pile Supabase LOCALE (`supabase status`), les autres sont générées au hasard.
 *
 *   node scripts/dev/env.mjs hook   -> écrit supabase/.env (avant `supabase start`)
 *   node scripts/dev/env.mjs        -> écrit aussi .env.local (Supabase doit tourner)
 *   node scripts/dev/env.mjs --force pour réécrire .env.local
 */
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { localSupabase } from "./lib.mjs";

// Valeur factice partagée avec .env.example et la CI : jamais utilisée hors du poste de développement.
const HOOK_SECRET = "v1,whsec_ZmFrZS1zZWNyZXQtZm9yLWxvY2FsLWRldi1vbmx5";
const args = process.argv.slice(2);
const hookOnly = args.includes("hook");
const force = args.includes("--force");

if (!existsSync("supabase/config.jsonc")) {
  console.error("Lancez cette commande depuis le dossier du projet (celui qui contient package.json).");
  process.exit(1);
}

if (!existsSync("supabase/.env")) {
  writeFileSync("supabase/.env", `SEND_SMS_HOOK_SECRET=${HOOK_SECRET}\n`);
  console.info("OK  supabase/.env créé (secret factice du crochet SMS, local uniquement).");
} else {
  console.info("OK  supabase/.env existe déjà.");
}
if (hookOnly) process.exit(0);

if (existsSync(".env.local") && !force) {
  console.info("OK  .env.local existe déjà (utilisez --force pour le réécrire).");
  process.exit(0);
}

let keys;
try {
  keys = localSupabase();
} catch (error) {
  console.error(`${error.message} Puis relancez \`pnpm dev:env\`.`);
  process.exit(1);
}

const random = () => randomBytes(36).toString("base64url");
writeFileSync(
  ".env.local",
  [
    "# Généré par `pnpm dev:env`. Valeurs LOCALES uniquement : ne jamais committer ni réutiliser en ligne.",
    "NEXT_PUBLIC_APP_URL=http://127.0.0.1:3000",
    `NEXT_PUBLIC_SUPABASE_URL=${keys.url}`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${keys.anonKey}`,
    "APP_ENV=local",
    `SUPABASE_SERVICE_ROLE_KEY=${keys.serviceRoleKey}`,
    "PAYMENT_PROVIDER=mock",
    "SMS_PROVIDER=mock",
    "EMAIL_PROVIDER=console",
    `CRON_SECRET=${random()}`,
    "SMS_ALLOWED_COUNTRY_CODES=241",
    "SMS_DAILY_BUDGET=500",
    `RATE_LIMIT_PEPPER=${random()}`,
    `SEND_SMS_HOOK_SECRET=${HOOK_SECRET}`,
    `SESSION_ACTIVITY_SECRET=${random()}`,
    `DOCUMENT_LINK_SECRET=${random()}`,
    `PAYMENT_WEBHOOK_SECRET=${random()}`,
    "",
  ].join("\n"),
);
console.info("OK  .env.local écrit. Lancez maintenant `pnpm dev` puis ouvrez http://127.0.0.1:3000");
