/**
 * Catalogue of the in-app and e-mail notifications (E1). One entry per business fact: who it concerns, its category
 * (preferences are per category), whether it can be switched off, and the French text. Texts: no emoji, short
 * sentences, no technical word, nothing typed in that belongs to an event (variables).
 */

export type NotificationCategory =
  "registration" | "payment" | "document" | "event" | "reminder" | "account" | "organizer";

/** Critical categories cannot be switched off (security, money). */
export const criticalCategories: readonly NotificationCategory[] = ["account", "payment"];

export const categoryLabels: Record<NotificationCategory, { label: string; hint: string }> = {
  registration: { label: "Inscriptions", hint: "Place réservée, dossier reçu, dossier validé." },
  payment: { label: "Paiements", hint: "Paiement reçu, refusé ou à compléter. Toujours actif." },
  document: { label: "Documents", hint: "Pièces à vérifier, refusées ou à fournir." },
  event: { label: "Événements", hint: "Changement de lieu ou d'horaire, annulation." },
  reminder: { label: "Rappels", hint: "Rappels avant l'événement." },
  account: { label: "Compte et sécurité", hint: "Connexion, changement d'e-mail. Toujours actif." },
  organizer: { label: "Équipe organisatrice", hint: "Nouvelles inscriptions et pièces à traiter." },
};

export interface CatalogVars {
  event?: string;
  person?: string;
  amount?: number;
  reason?: string;
  count?: number;
}

export interface CatalogEntry {
  category: NotificationCategory;
  /** Where the bell sends the person. */
  href: string;
  render(vars: CatalogVars): { title: string; body: string };
}

const fcfa = (n: number) => `${n.toLocaleString("fr-FR").replace(/[  ]/g, " ")} FCFA`;
const e = (v: CatalogVars) => v.event ?? "l'événement";

export const notificationCatalog = {
  "inapp.seat.reserved": {
    category: "registration",
    href: "/inscriptions",
    render: (v) => ({
      title: "Place réservée",
      body: `Ta place pour ${e(v)} est réservée. Termine le paiement à temps.`,
    }),
  },
  "inapp.registration.validated": {
    category: "registration",
    href: "/inscriptions",
    render: (v) => ({ title: "Dossier validé", body: `Ton dossier pour ${e(v)} est validé. Ton billet est prêt.` }),
  },
  "inapp.payment.confirmed": {
    category: "payment",
    href: "/inscriptions",
    render: (v) => ({
      title: "Paiement confirmé",
      body: `Nous avons reçu ${fcfa(v.amount ?? 0)} pour ${e(v)}.`,
    }),
  },
  "inapp.payment.rejected": {
    category: "payment",
    href: "/inscriptions",
    render: (v) => ({ title: "Paiement refusé", body: `Ton paiement pour ${e(v)} n'a pas pu être validé.` }),
  },
  "inapp.document.refused": {
    category: "document",
    href: "/inscriptions",
    render: (v) => ({ title: "Document à refaire", body: `Un document pour ${e(v)} est à renvoyer.` }),
  },
  "inapp.event.changed": {
    category: "event",
    href: "/inscriptions",
    render: (v) => ({ title: "Événement modifié", body: `${e(v)} a changé de lieu ou d'horaire.` }),
  },
  "inapp.event.cancelled": {
    category: "event",
    href: "/inscriptions",
    render: (v) => ({ title: "Événement annulé", body: `${e(v)} est annulé. Tu es remboursé en totalité.` }),
  },
  "inapp.account.email_changed": {
    category: "account",
    href: "/profil",
    render: () => ({ title: "Adresse e-mail modifiée", body: "L'adresse e-mail de ton compte vient de changer." }),
  },
  "inapp.organizer.registration_new": {
    category: "organizer",
    href: "/staff",
    render: (v) => ({
      title: "Nouvelle inscription",
      body: `${v.person ?? "Une personne"} s'est inscrite à ${e(v)}.`,
    }),
  },
  "inapp.organizer.documents_pending": {
    category: "organizer",
    href: "/staff",
    render: (v) => ({
      title: "Documents à vérifier",
      body: `${v.count ?? 1} document(s) attendent une vérification pour ${e(v)}.`,
    }),
  },
} as const satisfies Record<string, CatalogEntry>;

export type CatalogKind = keyof typeof notificationCatalog;
export const catalogKinds = Object.keys(notificationCatalog) as CatalogKind[];
