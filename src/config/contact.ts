/**
 * Official contact channels (charte v1.0). Single source: never repeat them in components.
 * To replace before production with an address on the company domain (SPF/DKIM/DMARC, SEC-27; D-014 point 26).
 */
export const officialContact = {
  email: "sporting241contact@gmail.com",
  phoneDisplay: "+241 62 97 86 04",
  phoneE164: "+24162978604",
  /** WhatsApp is the club's fastest channel (dossier du site). Same number, digits only for wa.me links. */
  whatsappDigits: "24162978604",
  /** Promise shown next to the contact form and on the thank-you page. Hypothesis to confirm (D-095). */
  responseDelay: "sous 24 h, du lundi au samedi",
} as const;
