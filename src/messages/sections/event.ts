/** French texts: section "event" (see src/messages/fr.ts). Its own module so a page only downloads the sections it uses. */
export const sec_event = {
  back: "Tous les événements",
  metaFallback: (sport: string, when: string, venue: string) => [sport, when, venue].filter(Boolean).join(" · "),
  shareImageAlt: (name: string) => `Visuel de partage : ${name}`,
  summaryLabel: "Résumé de l’événement",
  aboutTitle: "À propos",
  datesTitle: "Dates et horaires",
  sessionTime: (from: string, to: string) => `de ${from} à ${to}`,
  venueTitle: "Lieu",
  venueMissing: "Lieu communiqué prochainement",
  directions: "Voir l’itinéraire",
  newTab: "(s’ouvre dans un nouvel onglet)",
  categoriesTitle: "Catégories et tarifs",
  categoriesLead:
    "Ton âge est calculé à la date de référence de l’événement. Tu peux t’inscrire dans toute catégorie qui te correspond.",
  ageReference: (when: string) => `Âge calculé au ${when}.`,
  sexes: { any: "Mixte", female: "Féminin", male: "Masculin" },
  price: "Tarif",
  free: "Gratuit",
  places: {
    left: (n: number) => (n === 1 ? "1 place restante" : `${n} places restantes`),
    full: "Complet",
    closed: "Inscriptions closes",
    progress: (taken: number, quota: number) => `${taken} ${taken > 1 ? "places prises" : "place prise"} sur ${quota}`,
  },
  categoryDeadline: (when: string) => `Inscription jusqu’au ${when}`,
  documentsTitle: "Documents à fournir",
  documentsLead: "Tu les ajoutes pendant l’inscription, depuis ton téléphone.",
  documentsNone: "Aucun document n’est demandé pour cet événement.",
  documentsMinors: "pour les mineurs",
  rulesTitle: "Règlement",
  rulesOpen: (version: number) => `Lire le règlement (version ${version})`,
  rulesMissing: "Le règlement sera publié avant l’ouverture des inscriptions.",
  refundTitle: "Remboursement",
  faqTitle: "Questions fréquentes",
  faq: [
    {
      question: "Comment est calculée ma catégorie ?",
      answer:
        "Selon ton âge à la date de référence de l’événement, indiquée dans la rubrique « Catégories et tarifs ». Le système te propose les catégories qui te correspondent.",
    },
    {
      question: "Comment payer ?",
      answer: "Par Mobile Money, depuis ton téléphone, au moment de l’inscription. Tu reçois ensuite une confirmation.",
    },
    {
      question: "Que reçois-je après mon inscription ?",
      answer: "Un billet avec un code QR, à présenter à l’entrée de l’événement. Il reste disponible dans ton espace.",
    },
    {
      question: "Mon enfant est mineur, comment l’inscrire ?",
      answer:
        "Le parent ou le tuteur crée le compte, ajoute l’enfant puis l’inscrit, avec une autorisation parentale si elle est demandée.",
    },
  ],
  cta: {
    register: "S’inscrire",
    full: "Complet",
    closed: "Inscriptions closes",
    soon: "Inscriptions bientôt ouvertes",
  },
  opensOn: (when: string) => `Ouverture le ${when}`,
  closesOn: (when: string) => `Inscriptions jusqu’au ${when}`,
  closedOn: (when: string) => `Inscriptions closes depuis le ${when}`,
  countdown: {
    days: (n: number) => `Plus que ${n} jours pour t’inscrire`,
    hours: (h: number, m: number) => `Plus que ${h} h ${String(m).padStart(2, "0")} pour t’inscrire`,
    minutes: (m: number) => `Plus que ${m} min pour t’inscrire`,
  },
  share: {
    title: "Partager",
    whatsapp: "Partager sur WhatsApp",
    shortLink: "Lien court",
    text: (name: string, when: string, url: string) =>
      [`${name}${when ? ` : ${when}` : ""}.`, `Inscription en ligne : ${url}`].join(" "),
  },
  sportTag: (sport: string) => `Sport : ${sport}`,
  sessions: (n: number) => (n === 1 ? "1 session" : `${n} sessions`),
} as const;
