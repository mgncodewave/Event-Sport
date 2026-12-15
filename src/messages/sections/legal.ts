/** French texts: section "legal" (see src/messages/fr.ts). Its own module so a page only downloads the sections it uses. */
export const sec_legal = {
  provisional:
    "Texte provisoire : à relire par un juriste avant l’ouverture au public. Les informations entre crochets restent à compléter.",
  updated: "Dernière mise à jour : décembre 2026",
  notice: {
    title: "Mentions légales",
    sections: [
      {
        title: "Éditeur du site",
        paragraphs: [
          "Events Sporting est édité à Libreville (Gabon).",
          "[Forme juridique, numéro d’immatriculation, adresse du siège et nom du responsable de la publication à compléter.]",
        ],
      },
      {
        title: "Contact",
        paragraphs: ["Téléphone et e-mail officiels : voir le pied de page de chaque page du site."],
      },
      {
        title: "Hébergement",
        paragraphs: ["[Nom et adresse de l’hébergeur à compléter au moment du déploiement.]"],
      },
      {
        title: "Propriété intellectuelle",
        paragraphs: [
          "Le nom et le logo Events Sporting et les contenus du site appartiennent à leurs titulaires. Toute reproduction sans autorisation est interdite.",
        ],
      },
      {
        title: "Responsabilité",
        paragraphs: [
          "Les informations d’un événement (dates, lieu, tarifs, règlement) sont fournies par l’organisateur et peuvent évoluer. Les conditions applicables sont celles affichées sur la page de l’événement au moment de l’inscription.",
        ],
      },
    ],
  },
  privacy: {
    title: "Politique de confidentialité",
    sections: [
      {
        title: "Qui est responsable de vos données",
        paragraphs: [
          "L’éditeur d’Events Sporting est responsable du traitement des données collectées sur la plateforme.",
        ],
      },
      {
        title: "Données collectées",
        paragraphs: [
          "Pour t’inscrire à un événement, nous collectons : ton numéro de téléphone, ton nom, ta date de naissance, ton sexe, une personne à prévenir en cas d’urgence et, selon l’événement, des documents (pièce d’identité, autorisation parentale, certificat médical).",
          "Pour un enfant mineur, ces données sont fournies et gérées par son parent ou son tuteur légal.",
        ],
      },
      {
        title: "Pourquoi nous les utilisons",
        paragraphs: [
          "Gérer ton inscription et ton paiement, te placer dans la bonne catégorie, vérifier tes documents, contrôler ton billet à l’entrée, te prévenir en cas de changement et respecter nos obligations légales.",
        ],
      },
      {
        title: "Qui y a accès",
        paragraphs: [
          "Seules les personnes de l’organisation qui en ont besoin, pour l’événement concerné et pour une durée limitée. Nous ne vendons pas tes données.",
        ],
      },
      {
        title: "Combien de temps nous les gardons",
        paragraphs: ["[Durées de conservation par type de donnée à compléter après validation juridique.]"],
      },
      {
        title: "Tes droits",
        paragraphs: [
          "Tu peux demander l’accès à tes données, leur correction ou leur suppression en contactant l’organisation (coordonnées en pied de page).",
        ],
      },
      {
        title: "Cookies",
        paragraphs: [
          "Le site utilise les cookies nécessaires à la connexion et à la sécurité. Il n’utilise ni publicité ni suivi publicitaire.",
          "Si tu l’acceptes dans le bandeau prévu à cet effet, le site mesure aussi sa fréquentation avec Google Analytics (pages vues, type d’appareil, pays). Sans ton accord, rien n’est chargé. Tu peux changer d’avis à tout moment en effaçant les données du site dans ton navigateur.",
        ],
      },
    ],
  },
} as const;
