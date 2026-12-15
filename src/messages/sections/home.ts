/** French texts: section "home" (see src/messages/fr.ts). Its own module so a page only downloads the sections it uses. */
export const sec_home = {
  title: "Events Sporting",
  lead: "Inscris-toi à un événement, paie en Mobile Money et reçois ton billet QR.",
  logoAlt: "Logo Events Sporting",
  headline: ["Ton événement.", "Ton dossard."],
  cta: "Voir les événements",
  staffArea: "Espace organisateur",
  nav: {
    label: "Navigation principale",
    home: "Accueil",
    events: "Événements",
    how: "Comment ça marche",
    faq: "Questions",
    contact: "Contact",
    staff: "Espace organisateur",
    open: "Ouvrir le menu",
    close: "Fermer le menu",
  },
  metaDescription:
    "Events Sporting, la plateforme des événements sportifs à Libreville : inscription aux événements sportifs, paiement Airtel Money et Moov Money, billet QR.",
  login: "Connexion",
  cards: {
    payment: { title: "Paiement reçu", text: "Mobile Money" },
    ticket: { title: "Billet QR prêt", text: "À présenter à l’entrée" },
  },
  phone: { title: "Ton billet", valid: "Billet validé", hint: "Présente-le à l’entrée" },
  live: {
    open: (n: number) => (n === 1 ? "1 événement ouvert aux inscriptions" : `${n} événements ouverts aux inscriptions`),
    none: "Aucun événement ouvert pour le moment. Les prochains seront annoncés ici.",
  },
  stats: {
    label: "Les chiffres de la plateforme",
    open: "Événements ouverts",
    sports: "Sports proposés",
    participants: "Inscrits au total",
  },
  stepsLabel: "Comment ça marche",
  stepsTitle: "Trois étapes, depuis ton téléphone",
  stepLabel: (n: number) => `Étape ${n}`,
  eyebrows: {
    how: "Comment ça marche",
    events: "À l’affiche",
    cases: "Sur le terrain",
    reviews: "Ils en parlent",
    partners: "Ils nous soutiennent",
    faq: "Questions",
  },
  band: ["Airtel Money", "Moov Money", "Billet QR", "Accueil même sans réseau", "Mineurs encadrés", "Libreville"],
  bandLabel: "Ce que fait la plateforme",
  caseBoard: { challenge: "Le défi", solution: "Avec Events Sporting", result: "Résultat" },
  faqAside: {
    lead: "Tu ne trouves pas ta réponse\u00a0? L’équipe répond sur WhatsApp.",
    cta: "Poser ma question",
  },
  steps: [
    { title: "Inscris-toi", text: "Choisis ton événement et ta catégorie." },
    { title: "Paie en Mobile Money", text: "Depuis ton téléphone, sans espèces." },
    { title: "Reçois ton billet QR", text: "Présente-le à l’entrée de l’événement." },
  ],
  next: {
    title: "Prochains événements",
    empty: "Aucun événement à venir pour le moment. Reviens bientôt, les prochains seront publiés ici.",
    all: "Tous les événements",
  },
  partners: {
    title: "Partenaires",
    empty: "Nos partenaires seront présentés ici.",
    cta: "Devenir partenaire",
    ctaSubject: "Devenir partenaire d’Events Sporting",
  },
  cases: {
    title: "Études de cas",
    lead: "Des événements réels, organisés avec la plateforme. Les résultats sont publiés après chaque événement, chiffres vérifiés.",
    current: "En cours",
    items: [
      {
        name: "Weekend Cup 2026",
        sport: "Football",
        period: "Du 5 au 27 décembre 2026, Libreville",
        challenge:
          "Inscrire une centaine de joueurs, encaisser en Mobile Money, vérifier l’âge des mineurs et contrôler l’entrée sans file d’attente.",
        solution: [
          "Inscription en ligne et paiement Airtel Money ou Moov Money",
          "Vérification des pièces et autorisations parentales",
          "Billet QR et accueil qui marche même sans réseau",
        ],
        result: "Résultats publiés après l’événement.",
      },
    ],
  },
  reviews: {
    title: "Avis des participants",
    empty:
      "Les premiers avis seront publiés après la Weekend Cup 2026, avec l’accord de leurs auteurs. Aucun avis n’est inventé.",
    rating: (n: number) => `Note : ${n} sur 5`,
  },
  team: {
    title: "L’équipe",
  },
  faq: {
    title: "Questions fréquentes",
    items: [
      {
        q: "Comment payer mon inscription ?",
        a: "En Mobile Money, avec Airtel Money ou Moov Money, depuis ton téléphone. Ta place est confirmée dès que le paiement est reçu, et ton billet QR apparaît dans ton espace.",
      },
      {
        q: "Mon enfant a moins de 18 ans : que faut-il faire ?",
        a: "Vous inscrivez votre enfant depuis votre propre compte de parent. Selon l’événement, une autorisation parentale et une pièce d’identité vous sont demandées. Elles sont vérifiées par l’équipe de l’événement, puis supprimées 30 jours après.",
      },
      {
        q: "Je n’ai pas reçu mon billet : que faire ?",
        a: "Connecte-toi avec ton numéro de téléphone : ton billet QR est dans « Mes inscriptions ». Si le paiement est encore en attente, la page te le dit. Sinon, contacte-nous sur WhatsApp avec la référence de ton inscription.",
      },
      {
        q: "Puis-je être remboursé ?",
        a: "Chaque événement a sa propre politique de remboursement, affichée sur sa page avant l’inscription. Si l’organisateur annule l’événement, tu es remboursé.",
      },
      {
        q: "Faut-il une connexion internet le jour de l’événement ?",
        a: "Non. Présente ton billet QR à l’entrée, même en capture d’écran. L’application d’accueil des organisateurs fonctionne aussi sans réseau.",
      },
    ],
  },
  contact: {
    title: "Une question\u00a0? Écris-nous",
    lead: "Organisateur, parent ou participant : envoie ta demande, elle part directement sur notre WhatsApp.",
    promise: (delay: string) => `Réponse ${delay}.`,
    name: "Ton prénom",
    topic: "Sujet",
    topics: ["Inscription à un événement", "Organiser un événement", "Devenir partenaire", "Autre question"],
    message: "Ton message",
    messageHint: "Pas de mot de passe, ni de code reçu par SMS.",
    submit: "Envoyer sur WhatsApp",
    orCall: "Ou appelle-nous",
    orMail: "Ou écris par e-mail",
    whatsappText: (name: string, topic: string, message: string) =>
      `Bonjour Events Sporting, je suis ${name}. Sujet : ${topic}. ${message}`,
    errors: { name: "Indique ton prénom.", message: "Écris ton message (10 caractères au moins)." },
  },
  mobileBar: {
    label: "Actions rapides",
    call: "Appeler",
    ask: "Poser une question",
  },
} as const;
