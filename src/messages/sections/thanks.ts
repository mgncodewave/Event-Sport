/** French texts: section "thanks" (see src/messages/fr.ts). Its own module so a page only downloads the sections it uses. */
export const sec_thanks = {
  title: "Merci, ta demande est partie",
  metaDescription: "Confirmation de l’envoi de ta demande à Events Sporting.",
  lead: (delay: string) => `Nous te répondons ${delay} sur WhatsApp ou par téléphone.`,
  noWhatsapp: "WhatsApp ne s’est pas ouvert ? Appelle-nous ou écris-nous par e-mail.",
  next: "En attendant",
  events: "Voir les événements",
  faq: "Lire les questions fréquentes",
  home: "Retour à l’accueil",
} as const;
