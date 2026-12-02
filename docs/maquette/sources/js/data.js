/* Données fictives de démonstration (sauf contacts officiels et nom de l'événement, à confirmer) */
window.REF_DATE = new Date(2026, 11, 5); // 5 décembre 2026
window.EVENTS = [
  { id: 'weekend-cup', name: 'Weekend Cup 2026', sport: 'Football', date: 'Samedi 5 décembre 2026', short: '5 déc.', span: 'Chaque week-end du 5 au 27 décembre', place: 'Libreville (lieu à confirmer)', from: 5000, total: 100, taken: 62, status: 'open',
    desc: 'Tournoi de football pour les jeunes talents de Libreville, organisé chaque week-end de décembre par Sporting 241.',
    cats: [ { id: 'u13', label: 'U13 à U15', min: 12, max: 14, quota: 30, taken: 24, price: 5000 }, { id: 'u16', label: 'U16 à U18', min: 15, max: 17, quota: 30, taken: 26, price: 5000 }, { id: 'u19', label: 'U19 à U23', min: 18, max: 22, quota: 40, taken: 12, price: 5000 } ] },
  { id: 'and1', name: 'And 1 Street Night', sport: 'Basketball', date: 'Date à venir', short: 'Bientôt', span: 'Soirée de basket urbain', place: 'Libreville', from: 3000, total: 80, taken: 0, status: 'soon', desc: 'Soirée de basket de rue, ouverture des inscriptions prochainement.', cats: [] },
  { id: 'tkd', name: 'Open Big Man TKD', sport: 'Arts martiaux', date: 'Samedi 19 décembre 2026', short: '19 déc.', span: 'Journée de combats et démonstrations', place: 'Nzeng Ayong, Libreville', from: 4000, total: 60, taken: 60, status: 'full', desc: 'Open de taekwondo ouvert aux clubs de la région.', cats: [] },
];
window.PARTICIPANTS = [
  { id: 'P-0412', nom: 'Mba Obiang', prenom: 'Junior', cat: 'U16 à U18', age: 16, statut: 'validee', paye: true, tel: '07 12 34 56' },
  { id: 'P-0413', nom: 'Nzamba', prenom: 'Grâce', cat: 'U13 à U15', age: 13, statut: 'docs', paye: true, tel: '06 45 67 89' },
  { id: 'P-0414', nom: 'Ondo Ndong', prenom: 'Kévin', cat: 'U19 à U23', age: 20, statut: 'validee', paye: true, tel: '07 98 76 54' },
  { id: 'P-0415', nom: 'Moussavou', prenom: 'Léa', cat: 'U13 à U15', age: 12, statut: 'refusee', paye: true, tel: '06 11 22 33' },
  { id: 'P-0416', nom: 'Bekale', prenom: 'Samuel', cat: 'U16 à U18', age: 17, statut: 'attente', paye: false, tel: '07 55 44 33' },
  { id: 'P-0417', nom: 'Ntoutoume', prenom: 'Ange', cat: 'U19 à U23', age: 19, statut: 'validee', paye: true, tel: '06 77 88 99' },
  { id: 'P-0418', nom: 'Essono', prenom: 'Marie', cat: 'U16 à U18', age: 15, statut: 'docs', paye: true, tel: '07 31 42 53' },
  { id: 'P-0419', nom: 'Mouketou', prenom: 'Dylan', cat: 'U13 à U15', age: 14, statut: 'validee', paye: true, tel: '06 64 75 86' },
];
window.STATUS = {
  brouillon: ['b-gray', 'pencil', 'Brouillon'], attente: ['b-gold', 'clock', 'À payer'], reservee: ['b-gold', 'ticket', 'À payer au guichet'], payee: ['b-blue', 'circle-check', 'Payée'],
  docs: ['b-blue', 'file-text', 'Documents en vérification'], refusee: ['b-red', 'triangle-alert', 'Documents refusés'], validee: ['b-green', 'circle-check', 'Inscription validée'],
  presente: ['b-navy', 'user', 'Présent'], expiree: ['b-gray', 'clock', 'Délai dépassé'], annulee: ['b-gray', 'circle-x', 'Annulée'],
};
window.TXNS = [
  { id: 'TX-90812', who: 'Mba Obiang J.', op: 'Airtel Money', amt: 5000, st: 'confirme', at: '09:12' },
  { id: 'TX-90813', who: 'Nzamba G.', op: 'Moov Money', amt: 5000, st: 'confirme', at: '09:40' },
  { id: 'TX-90814', who: 'Ondo Ndong K.', op: 'Airtel Money', amt: 5000, st: 'ecart', at: '10:05', note: 'Reçu 4 500 FCFA au lieu de 5 000' },
  { id: 'TX-90815', who: 'Bekale S.', op: 'Airtel Money', amt: 5000, st: 'attente', at: '10:31', note: 'En attente depuis 34 min' },
  { id: 'TX-90816', who: 'Ntoutoume A.', op: 'Guichet (espèces)', amt: 5000, st: 'confirme', at: '11:02' },
  { id: 'TX-90817', who: 'Essono M.', op: 'Moov Money', amt: 5000, st: 'echoue', at: '11:20', note: 'Solde insuffisant' },
];
window.QUEUE = [
  { id: 'D-211', who: 'Nzamba Grâce', cat: 'U13 à U15', age: 13, decl: '14/03/2013', docAge: 13, wait: '2 h 10', type: 'Acte de naissance + autorisation' },
  { id: 'D-212', who: 'Essono Marie', cat: 'U16 à U18', age: 15, decl: '02/08/2011', docAge: 15, wait: '1 h 25', type: 'Acte de naissance + autorisation' },
  { id: 'D-213', who: 'Mouketou Dylan', cat: 'U13 à U15', age: 14, decl: '20/01/2012', docAge: 13, wait: '48 min', type: 'Acte de naissance + autorisation', warn: true },
  { id: 'D-214', who: 'Obame Prisca', cat: 'U19 à U23', age: 21, decl: '11/05/2005', docAge: 21, wait: '20 min', type: 'Pièce d’identité' },
];
window.RISKS = [
  { id: 'R09', t: 'Paiement débité sans inscription confirmée', p: 3, i: 5, plan: 'Confirmation manuelle immédiate, SMS d’excuse, rapprochement avec le relevé de l’agrégateur' },
  { id: 'R29', t: 'Aucune connexion le jour J', p: 5, i: 3, plan: 'Mode hors ligne ; feuille d’émargement imprimée' },
  { id: 'R11', t: 'Opérateur non couvert (Moov)', p: 4, i: 4, plan: 'Annoncer les modes disponibles ; espèces au guichet' },
  { id: 'R18', t: 'Dossiers à valider en retard avant l’événement', p: 3, i: 4, plan: 'Renfort de vérificateurs ; régularisation à l’entrée' },
  { id: 'R41', t: 'Accident ou blessure', p: 3, i: 5, plan: 'Équipe de secours, contact d’urgence, journal d’incident' },
  { id: 'R44', t: 'Intempéries (pluie, chaleur)', p: 4, i: 3, plan: 'Abri, eau, report selon décision de la direction' },
  { id: 'R34', t: 'Mineur sans autorisation validée', p: 3, i: 4, plan: 'Contacter le parent ; refus jusqu’à régularisation' },
  { id: 'R31', t: 'Files d’attente trop longues', p: 3, i: 3, plan: 'Ouvrir une porte supplémentaire' },
  { id: 'R06', t: 'Date de naissance saisie avec erreur', p: 3, i: 3, plan: 'Vérification sur pièce à l’entrée' },
  { id: 'R16', t: 'Photos de documents illisibles', p: 4, i: 2, plan: 'Nouveau dépôt, régularisation à l’entrée' },
];
window.AUDIT = [
  ['11:42', 'Finance', 'Remboursement validé', 'TX-90810', 'Libreville · 41.x'],
  ['11:31', 'Vérificateur', 'Document refusé (illisible)', 'D-198', 'Libreville · 41.x'],
  ['11:05', 'Gestionnaire', 'Prolongation des inscriptions de 24 h', 'weekend-cup', 'Libreville · 41.x'],
  ['10:48', 'Admin', 'Rôle Finance attribué', 'profil 118', 'Libreville · 41.x'],
  ['10:12', 'Finance', 'Écart de paiement signalé', 'TX-90814', 'Libreville · 41.x'],
  ['09:55', 'Vérificateur', 'Document validé', 'D-201', 'Libreville · 41.x'],
];
window.NOTES = {
  S01: { o: 'Donner envie de s’inscrire et orienter en moins de 3 secondes.', r: ['Hero inspiré du modèle fourni : fond bleu nuit, anneau or, titre massif, bouton jaune', 'Logo non modifié, zone de protection respectée, alt « Sporting 241 »', 'Compteurs : valeurs réelles uniquement', 'Photo réelle à insérer à la place de l’emplacement'], s: ['Aucun événement ouvert : « Prochaine date bientôt » + rappel par téléphone'], ref: 'M02-01, RG-07' },
  S02: { o: 'Trouver son événement vite.', r: ['Filtres par sport', 'Badge de statut (ouvert, complet, bientôt) avec icône et texte', 'Jauge de places issue de la base'], s: ['Complet : liste d’attente (V1)', 'Aucun résultat'], ref: 'M02-02' },
  S03: { o: 'Informer et convertir : quand, où, combien, comment.', r: ['Bandeau d’action collé en bas sur mobile', 'Catégories avec tarifs et places restantes', 'Documents requis affichés avant l’inscription'], s: ['Ouvert', 'Presque complet', 'Complet', 'Clos'], ref: 'M02-03, M02-05' },
  S04: { o: 'Créer ou ouvrir son compte sans mot de passe.', r: ['Numéro à 8 chiffres (+241)', 'Code à 6 chiffres (démo : 123456), valable 10 min, 5 essais maximum', 'Renvoi du code après 30 s'], s: ['Code faux', 'Trop d’essais', 'Numéro invalide'], ref: 'M01-01, M01-02, M01-07' },
  S05: { o: 'Identifier la personne à inscrire.', r: ['Choix « Je m’inscris » ou « J’inscris mon enfant »', 'Âge calculé à la date de référence (5 déc. 2026)', 'Moins de 18 ans : parcours parent, consentements, messages envoyés au parent'], s: ['Date incohérente', 'Doublon détecté'], ref: 'M04-02, M04-03, RG-01, RG-02' },
  S06: { o: 'Valider la catégorie calculée et le règlement.', r: ['Catégorie proposée automatiquement avec la raison', 'Si aucune catégorie ne convient : alternative proposée', 'Acceptation du règlement horodatée', 'Total affiché avant paiement'], s: ['Hors catégorie', 'Catégorie complète'], ref: 'M04-04, RG-01' },
  S07: { o: 'Choisir le mode de paiement.', r: ['Place réservée 15 minutes, décompte visible', 'Total final avant paiement', 'Paiement au guichet : place réservée, reçu numéroté'], s: ['Réservation expirée'], ref: 'M05, RG-04, RG-07' },
  S08: { o: 'Rassurer pendant l’attente et gérer tous les résultats.', r: ['Confirmation par webhook, pas par le navigateur', 'Incertain : ne pas repayer, SMS à venir', 'Reprise possible après échec ou expiration'], s: ['En attente', 'Confirmé', 'Refusé', 'Expiré', 'Incertain'], ref: 'P4, RG-08, RG-09', sc: true },
  S09: { o: 'Fournir la preuve d’entrée, utilisable hors ligne.', r: ['QR signé, sans donnée personnelle', 'Actif seulement si paiement confirmé ET documents validés', 'Mineur : en attente tant que l’autorisation n’est pas validée'], s: ['Actif', 'En attente (motif affiché)'], ref: 'M07, RG-05, RG-11', toggle: true },
  S10: { o: 'Suivre ses dossiers et gérer ses demandes.', r: ['Statuts avec icône + texte + action attendue', 'Demande d’annulation selon la politique', 'Équipe : V1'], s: ['Aucune inscription'], ref: 'M04-11, P8' },
  S11: { o: 'Fournir les pièces et les consentements sans guichet.', r: ['Photo directe, compression (cible 400 Ko), formats JPG, PNG, PDF', 'Parent : consentement + droit à l’image séparés', 'Possibilité de reprendre plus tard'], s: ['Fichier trop lourd', 'Refusé (nouveau dépôt)'], ref: 'M06, RG-14, RG-15' },
  S12: { o: 'Piloter l’événement en un coup d’œil.', r: ['Indicateurs en direct, liste « À traiter » classée par urgence', 'Alertes issues des règles du registre de risques'], s: ['Aucun dossier en attente'], ref: 'M13-01, M13-02' },
  S13: { o: 'Traiter les dossiers vite.', r: ['Tri par ancienneté', 'Alerte d’écart d’âge', 'Escalade après 3 refus'], s: ['File vide'], ref: 'M06-03, RG-14' },
  S14: { o: 'Décider avec certitude.', r: ['Zoom et rotation', 'Âge calculé comparé à l’âge déclaré', 'Refus avec motif obligatoire'], s: ['Document illisible', 'Écart d’âge'], ref: 'M06-03, M06-04' },
  S15: { o: 'Rapprocher les paiements et rembourser.', r: ['Écarts signalés', 'Rattrapage manuel d’un paiement en attente', 'Remboursement validé par Finance uniquement'], s: ['Écart', 'En attente > 30 min'], ref: 'M05, RG-08, RG-10' },
  S16: { o: 'Consulter, filtrer, exporter.', r: ['Recherche et filtre par statut', 'Feuille d’émargement imprimable (secours jour J)'], s: ['Aucun résultat'], ref: 'M13-03, M13-04' },
  S17: { o: 'Anticiper les failles.', r: ['Matrice probabilité × impact', 'Plan B activable en un clic (diffusion aux équipes)'], s: ['Aucun risque critique'], ref: 'M11', v1: true },
  S18: { o: 'Informer le bon public, avec le bon ton.', r: ['Tutoiement pour les jeunes, vouvoiement pour les parents', 'Estimation du coût avant envoi', 'Messages promotionnels : consentement requis'], s: ['Segment vide'], ref: 'M12', v1: true },
  S19: { o: 'Organiser les matchs et la logistique sans conflit.', r: ['Détection de conflits (même équipe, même terrain, repos)', 'Diffusion des changements sous 10 minutes'], s: ['Conflit détecté'], ref: 'M09, M10', v1: true },
  S20: { o: 'Créer et publier un événement sans développeur.', r: ['Assistant en 3 étapes', 'Aperçu public en direct', 'Publication contrôlée'], s: ['Brouillon', 'Publié'], ref: 'M03, P6' },
  S21: { o: 'Faire entrer les participants vite, même sans internet.', r: ['Résultat en moins d’une seconde : vert, rouge, orange', 'Vibration + son', 'Hors ligne : scans mis en file, synchronisés au retour du réseau', 'Premier passage valide ; les suivants refusés avec heure et porte'], s: ['Valide', 'Déjà utilisé', 'Invalide', 'En attente', 'Hors ligne'], ref: 'M08, RG-12, RG-13', sim: true },
  S22: { o: 'Gérer les exceptions à l’entrée.', r: ['Recherche par nom, téléphone, numéro de billet', 'Régularisation : encaissement espèces, document manquant', 'Synchronisation visible'], s: ['Aucun résultat', 'Conflit de synchronisation'], ref: 'M08-03, M08-07' },
  S23: { o: 'Ouvrir la plateforme à d’autres organisateurs.', r: ['Espace isolé par organisation', 'Commission paramétrable', 'Modération avant publication'], s: ['Demande en attente'], ref: 'M14', v2: true },
  S24: { o: 'Garder le contrôle et la traçabilité.', r: ['Journal d’audit non modifiable (12 mois)', 'Rôles par organisation', 'État des sauvegardes'], s: ['Sauvegarde ancienne'], ref: 'M15' },
};
