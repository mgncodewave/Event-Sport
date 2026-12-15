/** French texts: section "app" (see src/messages/fr.ts). Its own module so a page only downloads the sections it uses. */
/**
 * All user-facing strings (French). Never hard-code text in components.
 * Voice: "tu" for young participants, "vous" for parents; short sentences; no emoji.
 */

export const sec_app = {
  name: "Events Sporting",
  tagline: "Le sport au service de la jeunesse gabonaise",
  skipToContent: "Aller au contenu",
  brandTop: "Events",
  brandBottom: "Sporting",
  brandSlogan: "Anticiper. Organiser. Réussir.",
  brandBaseline: "La performance de vos événements",
} as const;
