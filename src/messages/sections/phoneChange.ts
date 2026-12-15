/** French texts: section "phoneChange" (see src/messages/fr.ts). Its own module so a page only downloads the sections it uses. */
export const sec_phoneChange = {
  title: "Changer de numéro",
  lead: "Pour protéger ton compte, nous vérifions ton ancien numéro puis le nouveau.",
  newPhone: "Nouveau numéro",
  start: "Recevoir un code sur mon numéro actuel",
  oldCode: "Code reçu sur ton numéro actuel",
  newCode: "Code reçu sur ton nouveau numéro",
  confirm: "Confirmer",
  samePhone: "C’est déjà ton numéro.",
  unavailable: "Ce numéro ne peut pas être utilisé pour un compte.",
  applied: "Ton numéro a été changé.",
  scheduled: (date: string) =>
    `Pour les comptes de l’équipe, le changement est appliqué après 24 heures, le ${date}. Ton ancien numéro a été prévenu.`,
  smsOld: (code: string) =>
    `Events Sporting : code ${code} pour confirmer le changement de ton numero. Si ce n'est pas toi, ignore ce message et contacte-nous.`,
  smsNew: (code: string) => `Events Sporting : code ${code} pour valider ton nouveau numero. Ne le communique jamais.`,
  smsNoticeApplied:
    "Events Sporting : le numero de ton compte vient d'etre change. Si ce n'est pas toi, appelle le +241 62 97 86 04.",
  smsNoticeScheduled:
    "Events Sporting : un changement de numero de ton compte est prevu dans 24 h. Si ce n'est pas toi, appelle le +241 62 97 86 04.",
} as const;
