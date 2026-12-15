import type { StaffHelpId } from "@/messages/sections/help";

/** First match wins: the event sub-pages before the event pages themselves. */
const rules: [RegExp, StaffHelpId][] = [
  [/^\/staff\/(documents|evenements\/[^/]+\/documents)(\/|$)/, "documents"],
  [/^\/staff\/(guichet|evenements\/[^/]+\/guichet)(\/|$)/, "guichet"],
  [/^\/staff\/(paiements|evenements\/[^/]+\/paiements)(\/|$)/, "paiements"],
  [/^\/staff\/evenements\/[^/]+\/participants(\/|$)/, "participants"],
  [/^\/staff\/evenements\/[^/]+\/accueil(\/|$)/, "accueil"],
  [/^\/staff\/evenements\/[^/]+\/risques(\/|$)/, "risques"],
  [/^\/staff\/(equipe|evenements\/[^/]+\/equipe)(\/|$)/, "equipe"],
  [/^\/staff\/evenements(\/|$)/, "evenements"],
  [/^\/staff\/administration(\/|$)/, "administration"],
  [/^\/staff\/connexion(\/|$)/, "securite"],
];

/** Help topic of a staff page, so the "Aide sur cette page" button lands on the right section. */
export function staffHelpTopicFor(path: string): StaffHelpId {
  return rules.find(([pattern]) => pattern.test(path))?.[1] ?? "tableau-de-bord";
}
