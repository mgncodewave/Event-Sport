import type { DocumentType } from "./status";

/**
 * Age grid proposed by the Cahier des charges (annexe B). It is only a starting point: every bound is
 * editable per event, and the grid is still to be validated by the Direction des opérations (Q7).
 * Ages are those at the reference date of the event (RG-01).
 */
export interface DefaultCategory {
  label: string;
  ageMin: number;
  ageMax: number | null;
  /** Annexe B remark, shown as a hint. */
  note?: string;
}

export const defaultCategories: readonly DefaultCategory[] = [
  { label: "U7 à U9", ageMin: 5, ageMax: 8, note: "Mini-sport, parent présent" },
  { label: "U10 à U12", ageMin: 9, ageMax: 11 },
  { label: "U13 à U15", ageMin: 12, ageMax: 14 },
  { label: "U16 à U18", ageMin: 15, ageMax: 17, note: "Mineurs : autorisation parentale" },
  { label: "U19 à U23", ageMin: 18, ageMax: 22 },
  { label: "Seniors", ageMin: 23, ageMax: null },
];

/** Documents proposed for a new category: identity for everybody, parental authorization for minors. */
export const defaultDocuments: Readonly<Record<DocumentType, "none" | "all" | "minors">> = {
  identity: "all",
  parental_authorization: "minors",
  medical_certificate: "none",
  photo: "none",
};

/**
 * Skeleton of the rules (annexe C: points to cover). Headings only: the legal text is written, then
 * reviewed by a jurist, by the organisation. Nothing here is legal advice.
 */
export const rulesTemplate = [
  "RÈGLEMENT DE L’ÉVÉNEMENT",
  "",
  "1. Conditions de participation et âge",
  "[À compléter]",
  "",
  "2. Documents exigés",
  "[À compléter]",
  "",
  "3. Frais, remboursement et annulation",
  "[À compléter : la politique de remboursement de l’événement s’applique]",
  "",
  "4. Sécurité, santé et assurance",
  "[À compléter]",
  "",
  "5. Comportement et sanctions",
  "[À compléter]",
  "",
  "6. Droit à l’image et photos",
  "[À compléter]",
  "",
  "7. Données personnelles",
  "[À compléter]",
  "",
  "8. Responsabilité de l’organisateur",
  "[À compléter]",
  "",
  "9. Contact et réclamations",
  "[À compléter]",
].join("\n");

/** True while the text still contains the placeholders of the template. */
export function hasRulesPlaceholders(body: string): boolean {
  return body.includes("[À compléter");
}
