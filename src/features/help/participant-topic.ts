import type { PublicHelpId } from "@/messages/sections/help";

/** First match wins. Order: specific pages before their parents. */
const rules: [RegExp, PublicHelpId][] = [
  [/^\/evenements\/[^/]+\/inscription(\/|$)/, "inscription"],
  [/^\/inscriptions\/[^/]+\/documents(\/|$)/, "documents"],
  [/^\/inscriptions\/[^/]+\/(billet)(\/|$)/, "billet"],
  [/^\/(billet-hors-ligne)(\/|$)/, "billet"],
  [/^\/(recus?|recu-hors-ligne)(\/|$)/, "paiement"],
  [/^\/inscriptions\/[^/]+\/recu(\/|$)/, "paiement"],
  [/^\/inscriptions(\/|$)/, "paiement"],
  [/^\/profil\/telephone(\/|$)/, "telephone"],
  [/^\/notifications(\/|$)/, "notifications"],
  [/^\/connexion(\/|$)/, "compte"],
  [/^\/profil(\/|$)/, "compte"],
];

/** Topic of the public help page that explains a signed-in participant page (or null: general help). */
export function participantHelpTopicFor(path: string): PublicHelpId | null {
  return rules.find(([pattern]) => pattern.test(path))?.[1] ?? null;
}
