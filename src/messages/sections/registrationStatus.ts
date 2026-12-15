/** French texts: section "registrationStatus" (see src/messages/fr.ts). Its own module so a page only downloads the sections it uses. */
export const sec_registrationStatus = {
  draft: "Brouillon",
  pending_payment: "À payer",
  reserved_cash: "À payer au guichet",
  paid: "Payée",
  documents_review: "Documents en vérification",
  rejected: "Documents refusés",
  validated: "Inscription validée",
  present: "Présent",
  expired: "Délai dépassé",
  abandoned: "Abandonnée",
  cancelled: "Annulée",
  refunded: "Remboursée",
} as const;
