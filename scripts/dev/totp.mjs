#!/usr/bin/env node
/**
 * Affiche le code à 6 chiffres actuel d'une clé TOTP (RFC 6238), comme une application d'authentification.
 * Pratique en local quand on n'a pas son téléphone sous la main :  pnpm dev:totp JBSWY3DPEHPK3PXP
 */
import { createHmac } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Decode(input) {
  const clean = input.replace(/[\s=-]/g, "").toUpperCase();
  let bits = "";
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index === -1) throw new Error("Clé invalide : caractères base32 attendus (A-Z, 2-7).");
    bits += index.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

export function totp(secret, nowMs = Date.now(), digits = 6, step = 30) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(nowMs / 1000 / step)));
  const hmac = createHmac("sha1", base32Decode(secret)).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** digits).padStart(digits, "0");
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("totp.mjs")) {
  const secret = process.argv.slice(2).join("");
  if (!secret) {
    console.error("Usage : pnpm dev:totp <clé affichée sous le QR code>");
    process.exit(1);
  }
  const remaining = 30 - (Math.floor(Date.now() / 1000) % 30);
  console.info(`Code : ${totp(secret)}   (valable encore ${remaining} s)`);
}
