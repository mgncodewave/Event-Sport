/**
 * All user-facing strings (French). Never hard-code text in components.
 * Voice: "tu" for young participants, "vous" for parents; short sentences; no emoji.
 */
export const messages = {
  app: {
    name: "Event Sport",
    organization: "Sporting 241",
    tagline: "Le sport au service de la jeunesse gabonaise",
    skipToContent: "Aller au contenu",
  },
  home: {
    title: "Event Sport",
    lead: "Inscris-toi à un événement, paie en Mobile Money et reçois ton billet QR.",
    provisional: "Plateforme en construction. Les inscriptions ouvriront bientôt.",
    logoAlt: "Logo de Sporting 241",
  },
  errors: {
    VALIDATION: "Certaines informations sont incorrectes. Vérifie les champs signalés.",
    NON_AUTHENTIFIE: "Connecte-toi pour continuer.",
    SECOND_FACTEUR_REQUIS: "Saisissez le code de votre application d’authentification.",
    REAUTHENTIFICATION_REQUISE: "Pour cette action, confirmez votre identité avec votre code.",
    INTERDIT: "Cette action n’est pas autorisée.",
    INTROUVABLE: "Élément introuvable.",
    CONFLIT: "Les données ont changé. Recharge la page.",
    SERVICE_INDISPONIBLE: "L’envoi de SMS est momentanément indisponible. Réessaie un peu plus tard.",
    PLACE_INDISPONIBLE: "Cette catégorie est complète.",
    TROP_DE_REQUETES: "Trop de tentatives. Réessaie dans quelques minutes.",
    ERREUR_INTERNE: "Un problème est survenu. Réessaie dans un instant.",
  },
  registrationStatus: {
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
  },
  form: {
    required: "Obligatoire",
    optional: "Facultatif",
  },
  ui: {
    close: "Fermer",
    loading: "Chargement",
    emptyTitle: "Rien à afficher",
  },
  styleguide: {
    title: "Guide de style",
    intro: "Composants du design system Event Sport. Page interne, non indexée.",
  },
} as const;

export type Messages = typeof messages;
