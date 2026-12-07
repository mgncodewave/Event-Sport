/**
 * SMS templates (doc 09 §6.1, doc 01 §7): organisation name, "never share this code", no link.
 * Plain GSM-7 characters only, so one code fits in a single SMS segment (cost, delivery).
 */
export function loginCodeSms(code: string, organization = "Sporting 241"): string {
  if (!/^\d{6}$/.test(code)) throw new Error("login code must be 6 digits");
  return `${organization} - Events Sporting : ton code de connexion est ${code}. Valable 10 min. Ne le communique jamais, a personne.`;
}

/** GSM-7 basic charset check (a non-GSM character turns the SMS into UCS-2: 70 chars per segment instead of 160). */
export function isGsm7(text: string): boolean {
  return /^[A-Za-z0-9 @£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-./:;<=>?¡ÄÖÑÜ§¿äöñüà]*$/.test(text);
}
