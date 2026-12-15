/** French texts: section "help" (see src/messages/fr.ts). The help center of the staff space and of the public site. */
export interface HelpTopic {
  /** Anchor of the topic on its help page. */
  id: string;
  title: string;
  /** What the feature is for, in one sentence. */
  summary: string;
  steps: readonly string[];
  /** Optional advice or pitfall. */
  tip?: string;
}

const staffTopics = [
  {
    id: "tableau-de-bord",
    title: "Tableau de bord",
    summary:
      "La vue d’ensemble : votre prochain événement, les inscriptions, l’argent encaissé et ce qui attend une action.",
    steps: [
      "Ouvrez « Tableau de bord » dans le menu : c’est la page d’arrivée après la connexion.",
      "Regardez d’abord les tâches en attente (documents à vérifier, paiements à confirmer).",
      "Cliquez sur une carte pour aller directement à la page concernée.",
    ],
  },
  {
    id: "evenements",
    title: "Créer et publier un événement",
    summary: "Un événement se prépare en brouillon, puis se publie quand tout est prêt.",
    steps: [
      "Menu « Événements », puis « Nouvel événement » : un nom et une date suffisent pour commencer.",
      "Complétez ensuite chaque étape : lieu, dates d’ouverture et de clôture des inscriptions, catégories et tarifs en FCFA, documents à fournir, règlement et politique de remboursement.",
      "Utilisez « Aperçu » pour voir la page telle que les participants la verront.",
      "Publiez : la plateforme indique ce qui manque encore si la publication est bloquée.",
    ],
    tip: "Les modifications d’un événement publié sont inscrites au journal d’audit : prévenez les participants en cas de changement de lieu ou d’horaire.",
  },
  {
    id: "participants",
    title: "Liste des participants et exports",
    summary: "Toutes les inscriptions d’un événement, avec leur état (réservée, payée, documents, billet).",
    steps: [
      "Ouvrez l’événement, puis « Participants ».",
      "Filtrez par catégorie ou par état pour retrouver une personne.",
      "Exportez la liste au besoin : chaque export est enregistré, et aucun document d’identité n’est exportable.",
    ],
    tip: "Les numéros de téléphone sont masqués pour protéger les participants.",
  },
  {
    id: "documents",
    title: "Vérifier les documents",
    summary: "Contrôler les pièces déposées par les participants (âge, identité, autorisation parentale…).",
    steps: [
      "Menu « Documents » : les dossiers en attente apparaissent du plus ancien au plus récent.",
      "Ouvrez un dossier, comparez le document aux informations saisies, puis validez ou refusez en indiquant le motif.",
      "Un refus renvoie le participant vers un nouveau dépôt ; après trois refus, la décision revient au responsable.",
    ],
    tip: "Un dossier n’apparaît qu’une fois le paiement passé : la vérification ne commence pas avant.",
  },
  {
    id: "guichet",
    title: "Guichet : encaisser en espèces",
    summary: "Pour les participants qui paient sur place, au guichet de l’organisation.",
    steps: [
      "Menu « Guichet », choisissez l’événement.",
      "Recherchez l’inscription réservée « à payer au guichet ».",
      "Encaissez le montant indiqué (jamais un autre) et remettez le reçu affiché ou imprimé.",
    ],
    tip: "Chaque encaissement est enregistré à votre nom : comptez la caisse en fin de journée avec la page « Finances ».",
  },
  {
    id: "paiements",
    title: "Finances et paiements à vérifier",
    summary:
      "Suivre l’argent encaissé (Mobile Money, guichet) et confirmer les paiements déclarés par les participants.",
    steps: [
      "Menu « Finances » : totaux par moyen de paiement et liste des paiements.",
      "« À vérifier » : comparez chaque déclaration (numéro de transaction du SMS de l’opérateur) avec votre relevé Airtel Money ou Moov Money, puis confirmez ou refusez.",
      "Exportez les paiements pour votre comptabilité.",
    ],
    tip: "Ne confirmez jamais un paiement sans l’avoir retrouvé sur votre relevé.",
  },
  {
    id: "accueil",
    title: "Accueil le jour J (contrôle des billets)",
    summary: "Préparer les téléphones d’accueil qui scannent les billets QR, même sans réseau.",
    steps: [
      "Ouvrez l’événement, puis « Accueil ».",
      "Ajoutez chaque téléphone d’accueil : l’agent ouvre le lien, choisit un code PIN, et la liste des billets est copiée sur le téléphone.",
      "Définissez le code responsable : il autorise une entrée sans QR code quand le réseau est coupé.",
      "Imprimez la feuille de présence avant l’événement : elle sert de secours si la plateforme tombe plus de 15 minutes.",
      "Après l’événement, revoyez les exceptions et retirez l’accès des téléphones.",
    ],
    tip: "Préparez les téléphones la veille, avec du réseau : le jour J, ils fonctionnent hors ligne.",
  },
  {
    id: "risques",
    title: "Risques et incidents",
    summary: "Anticiper ce qui peut mal tourner et noter ce qui arrive le jour J.",
    steps: [
      "Ouvrez l’événement, puis « Risques ».",
      "Complétez le registre : pour chaque risque, sa probabilité, son impact et la parade prévue.",
      "Le jour J, déclarez chaque incident, puis marquez-le résolu avec la mesure prise.",
    ],
  },
  {
    id: "equipe",
    title: "Mon équipe : comptes et rôles",
    summary: "Créer les comptes de vos collaborateurs et choisir ce que chacun peut faire.",
    steps: [
      "Menu « Mon équipe » (réservé au responsable de l’organisation).",
      "Ajoutez un membre avec son e-mail et choisissez son rôle : responsable d’événement, finance, vérification des documents ou communication.",
      "Transmettez-lui le mot de passe provisoire affiché une seule fois ; il activera ensuite son application d’authentification.",
      "Changez un rôle ou retirez un accès depuis la liste : la personne en est informée et l’action est inscrite au journal.",
    ],
    tip: "Donnez à chacun le rôle le plus limité qui lui permet de travailler.",
  },
  {
    id: "administration",
    title: "Administration de la plateforme",
    summary: "Réservé aux administrateurs : organisateurs, comptes du personnel, état technique et journal d’audit.",
    steps: [
      "Menu « Administration ».",
      "« Organisateurs » : validez les demandes des nouveaux organisateurs.",
      "« Comptes » : donnez ou retirez un rôle à un compte existant.",
      "Consultez le journal d’audit (lecture seule) pour savoir qui a fait quoi.",
    ],
  },
  {
    id: "securite",
    title: "Connexion et sécurité de votre compte",
    summary: "L’espace du personnel demande un mot de passe et un code d’application d’authentification.",
    steps: [
      "À la première connexion, scannez le QR code avec une application d’authentification (Google Authenticator, Microsoft Authenticator, Aegis…).",
      "Imprimez ou recopiez vos codes de secours et rangez-les hors ligne.",
      "Téléphone perdu : utilisez un code de secours, puis activez votre nouvelle application.",
    ],
    tip: "La session se ferme après une période d’inactivité : reconnectez-vous simplement.",
  },
] as const satisfies readonly HelpTopic[];

const publicTopics = [
  {
    id: "compte",
    title: "Créer mon compte et me connecter",
    summary: "Ton compte, c’est ton numéro de téléphone : pas de mot de passe à retenir.",
    steps: [
      "Clique sur « Connexion » et saisis ton numéro (+241).",
      "Recopie le code reçu par SMS.",
      "Complète ton profil : nom, prénom, date de naissance.",
    ],
  },
  {
    id: "inscription",
    title: "M’inscrire à un événement",
    summary: "Choisis un événement, une catégorie, et ta place est réservée.",
    steps: [
      "Ouvre « Événements » et choisis le tien.",
      "Clique sur « S’inscrire », choisis la catégorie qui correspond à ton âge et lis le règlement.",
      "Ta place est réservée pendant un délai limité : paie avant la fin du délai pour la garder.",
    ],
    tip: "Pour inscrire un enfant, ajoute-le d’abord dans ton profil : un mineur n’a pas de compte, tu l’inscris depuis le tien.",
  },
  {
    id: "paiement",
    title: "Payer par Mobile Money ou au guichet",
    summary: "Airtel Money, Moov Money, ou espèces au guichet de l’organisateur.",
    steps: [
      "Mobile Money : valide la demande de paiement qui arrive sur ton téléphone.",
      "Si l’organisateur demande un envoi manuel : envoie le montant exact au numéro indiqué, puis « Déclarer mon paiement » en recopiant les informations du SMS de ton opérateur.",
      "Guichet : choisis « Payer au guichet » et présente-toi avant la fin du délai.",
      "Une fois le paiement confirmé, ton reçu est disponible dans « Mes inscriptions ».",
    ],
    tip: "Délai dépassé alors que tu as déjà envoyé l’argent ? Contacte l’organisateur avec ton reçu d’opérateur.",
  },
  {
    id: "documents",
    title: "Déposer mes documents",
    summary: "Certaines catégories demandent une pièce (âge, identité, autorisation parentale).",
    steps: [
      "Ouvre ton inscription, puis « Documents ».",
      "Photographie chaque document à plat, bien éclairé, en entier.",
      "Un vérificateur le contrôle : tu es prévenu s’il est validé ou s’il faut le déposer de nouveau.",
    ],
  },
  {
    id: "billet",
    title: "Mon billet QR, même sans réseau",
    summary: "Ton billet est personnel : présente son QR code à l’entrée.",
    steps: [
      "Ouvre « Mes inscriptions », puis ton billet.",
      "Garde-le sur ton téléphone : il reste lisible sans connexion une fois ouvert.",
      "À l’entrée, montre le QR code à l’agent d’accueil.",
    ],
    tip: "Ne partage pas ton QR code : il ne sert qu’une fois.",
  },
  {
    id: "notifications",
    title: "Notifications et rappels",
    summary: "Place réservée, paiement, documents, changements d’horaire et rappels avant l’événement.",
    steps: [
      "Ouvre « Notifications » pour voir tous tes messages.",
      "Dans les préférences, choisis comment être prévenu ; les messages de sécurité et de paiement arrivent toujours.",
    ],
  },
  {
    id: "telephone",
    title: "Changer de numéro de téléphone",
    summary: "Pour protéger ton compte, nous vérifions l’ancien numéro puis le nouveau.",
    steps: [
      "Ouvre ton profil, puis « Changer de numéro ».",
      "Recopie le code reçu sur l’ancien numéro, puis celui reçu sur le nouveau.",
    ],
  },
  {
    id: "organisateur",
    title: "Je suis organisateur",
    summary: "Publiez vos événements, encaissez en Mobile Money et contrôlez les entrées.",
    steps: [
      "Faites votre demande via « Devenir organisateur » en bas de page.",
      "Une fois validé, connectez-vous à l’espace du personnel : son centre d’aide explique chaque fonction.",
    ],
  },
] as const satisfies readonly HelpTopic[];

export const sec_help = {
  navLabel: "Aide",
  pageButton: "Aide sur cette page",
  contents: "Sommaire",
  stepsLabel: "Étapes",
  tipLabel: "Bon à savoir",
  backToTop: "Retour au sommaire",
  stillStuck: "Toujours bloqué ? Appelez-nous :",
  staff: {
    metaTitle: "Centre d’aide",
    title: "Centre d’aide",
    lead: "Chaque fonction de l’espace, expliquée pas à pas. Le bouton « Aide sur cette page » vous amène directement à la bonne rubrique.",
    topics: staffTopics,
  },
  public: {
    metaTitle: "Aide",
    title: "Comment ça marche ?",
    lead: "Inscription, paiement, documents, billet : tout ce qu’il faut savoir, étape par étape.",
    topics: publicTopics,
  },
} as const;

export type StaffHelpId = (typeof staffTopics)[number]["id"];

export type PublicHelpId = (typeof publicTopics)[number]["id"];
