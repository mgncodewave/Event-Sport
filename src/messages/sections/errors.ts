/** French texts: section "errors" (see src/messages/fr.ts). Its own module so a page only downloads the sections it uses. */
export const sec_errors = {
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
} as const;
