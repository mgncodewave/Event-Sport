import type { DocumentType } from "./status";

/**
 * Age grid of the Weekend Cup 2026 (U7 to U23), as the organiser announces it: "U7 à U9" means children aged 7 to 9
 * inclusive, not "under 9" (D-073). Annexe B of the Cahier des charges proposed the same labels one year lower;
 * the organiser's own wording wins. Every bound is editable per event. Ages are those at the reference date (RG-01).
 */
export interface DefaultCategory {
  label: string;
  ageMin: number;
  ageMax: number | null;
  /** Remark shown as a hint. */
  note?: string;
}

export const defaultCategories: readonly DefaultCategory[] = [
  { label: "U7 à U9", ageMin: 7, ageMax: 9, note: "Mini-sport, parent présent" },
  { label: "U10 à U12", ageMin: 10, ageMax: 12 },
  { label: "U13 à U15", ageMin: 13, ageMax: 15 },
  { label: "U16 à U18", ageMin: 16, ageMax: 18, note: "Mineurs jusqu’à 17 ans : autorisation parentale" },
  { label: "U19 à U23", ageMin: 19, ageMax: 23, note: "Adultes" },
  { label: "Seniors", ageMin: 24, ageMax: null },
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
