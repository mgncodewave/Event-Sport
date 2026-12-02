(function () {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ic = (n, s = 20, c = '') => `<svg class="ic ${c}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(window.ICONS[n] || window.ICONS.info)}</svg>`;
const NB = ' ';
const fcfa = n => new Intl.NumberFormat('fr-FR').format(n).replace(/[\s ]/g, NB) + NB + 'FCFA';
const LOGO = 'assets/logo_256.png';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const SCREENS = [
  ['S01', 'Accueil', 'Public', ['visitor', 'part']], ['S02', 'Liste des événements', 'Public', ['visitor', 'part']], ['S03', 'Page événement', 'Public', ['visitor', 'part']],
  ['S04', 'Connexion par téléphone', 'Inscription', ['part']], ['S05', 'Profil du participant', 'Inscription', ['part']], ['S06', 'Catégorie et récapitulatif', 'Inscription', ['part']],
  ['S07', 'Paiement', 'Inscription', ['part']], ['S08', 'Suivi du paiement', 'Inscription', ['part']], ['S09', 'Billet QR', 'Inscription', ['part']],
  ['S10', 'Espace participant', 'Inscription', ['part']], ['S11', 'Documents et consentements', 'Inscription', ['part']],
  ['S12', 'Tableau de bord', 'Back-office', ['gest', 'admin']], ['S13', 'File de vérification', 'Back-office', ['verif', 'gest']], ['S14', 'Détail du dossier', 'Back-office', ['verif', 'gest']],
  ['S15', 'Paiements et caisse', 'Back-office', ['fin', 'admin']], ['S16', 'Participants', 'Back-office', ['gest', 'fin']], ['S17', 'Registre de risques', 'Back-office', ['gest'], 'V1'],
  ['S18', 'Communication', 'Back-office', ['gest'], 'V1'], ['S19', 'Planning et logistique', 'Back-office', ['gest'], 'V1'], ['S20', 'Création d’événement', 'Back-office', ['gest', 'admin']],
  ['S21', 'Accueil : scan', 'Accueil jour J', ['door']], ['S22', 'Accueil : recherche et régularisation', 'Accueil jour J', ['door']],
  ['S23', 'Organisateurs tiers', 'Administration', ['admin'], 'V2'], ['S24', 'Administration et audit', 'Administration', ['admin']],
];
const ROLES = [['all', 'Tous les écrans'], ['visitor', 'Visiteur'], ['part', 'Participant / parent'], ['verif', 'Vérificateur'], ['gest', 'Gestionnaire / Opérations'], ['fin', 'Finance'], ['door', 'Agent d’accueil'], ['admin', 'Admin']];
const ROLE_HOME = { all: 'S01', visitor: 'S01', part: 'S04', verif: 'S13', gest: 'S12', fin: 'S15', door: 'S21', admin: 'S24' };
const kindOf = id => { const n = +id.slice(1); return n <= 3 ? 'pub' : n <= 11 ? 'flow' : n <= 20 ? 'bo' : n <= 22 ? 'door' : 'bo'; };

const S = {
  role: 'all', device: 'desktop', offline: false, screen: 'S01', notes: innerWidth >= 1750, nav: false, navOpen: false,
  sport: 'Tous', eventId: 'weekend-cup', otpStep: false, scenario: 'success', ticketValid: true, tab: 'upcoming',
  reg: { who: 'adult', birth: '2004-03-12', first: 'Prisca', last: 'Obame', tel: '', ecName: 'Obame Alain', ecTel: '', op: 'airtel', payTel: '', payState: 'pending', docs: { id: false, auth: false, photo: false }, c: { parent: false, image: false, reg: false }, expire: Date.now() + 15 * 60000 },
  door: { tab: 'search', in: 128, exp: 412, pending: 0, q: '', result: null, regul: [{ id: 1, t: 'Document manquant', w: 'Essono Marie (U16 à U18)', a: 'Marquer régularisé' }, { id: 2, t: 'Non inscrit, paiement espèces', w: 'Walk-in : Nguema Paul', a: `Encaisser ${fcfa(5000)}` }, { id: 3, t: 'Autorisation parentale manquante', w: 'Nzamba Grâce (13 ans)', a: 'Appeler le parent' }], synced: null },
  queue: JSON.parse(JSON.stringify(window.QUEUE)), viewerId: 'D-211', zoom: 1, rot: 0, txFilter: 'all', txns: JSON.parse(JSON.stringify(window.TXNS)),
  pf: { q: '', st: 'all' }, riskCell: null, planB: {}, comm: { tpl: 'rappel', seg: 'incomplets', reg: 'tu' }, wiz: { step: 1, name: 'Weekend Cup 2026', sport: 'Football', date: '2026-12-12', place: 'Libreville', quota: 40, price: 5000, minAge: 12, maxAge: 14, docs: { id: true, auth: true, med: false } },
  admTab: 'audit', commission: 5, partner: [{ n: 'Club Océan Sport', s: 'En attente', e: 'Tournoi de beach-volley' }, { n: 'École Les Aiglons', s: 'Validé', e: 'Journée athlétisme' }],
  cancelAsked: false,
};
const R = S.reg;
const ageAt = (iso) => { const b = new Date(iso); if (isNaN(b)) return null; const r = window.REF_DATE; let a = r.getFullYear() - b.getFullYear(); const m = r.getMonth() - b.getMonth(); if (m < 0 || (m === 0 && r.getDate() < b.getDate())) a--; return a; };
const ev = () => window.EVENTS.find(e => e.id === S.eventId) || window.EVENTS[0];
const catFor = a => (ev().cats || []).find(c => a >= c.min && a <= c.max);
const isMinor = () => ageAt(R.birth) < 18 || R.who === 'minor';
const badge = k => { const [c, i, t] = window.STATUS[k] || window.STATUS.brouillon; return `<span class="badge ${c}">${ic(i === 'pencil' ? 'file-text' : i, 13)}${t}</span>`; };
const toast = (m, i = 'circle-check') => { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.innerHTML = ic(i, 18, '') + esc(m); requestAnimationFrame(() => t.classList.add('show')); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2800); };
const vib = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };

/* ---------------- Composants de mise en page ---------------- */
const logoImg = (h) => `<img src="${LOGO}" alt="Sporting 241" style="height:${h}px;width:auto">`;
function pubNav(active) {
  return `<nav class="nav ${S.navOpen ? 'open' : ''}" aria-label="Navigation principale">
    <button data-go="S01" aria-label="Accueil Sporting 241">${logoImg(46)}</button>
    <div class="links"><button data-go="S01" class="${active === 'S01' ? 'on' : ''}">Accueil</button><button data-go="S02" class="${active === 'S02' || active === 'S03' ? 'on' : ''}">Événements</button><button data-act="how">Comment ça marche</button><button data-act="faq">FAQ</button><button data-act="contact">Contact</button></div>
    <label class="searchbox">${ic('search', 18)}<span class="sr">Rechercher un événement</span><input type="search" placeholder="Rechercher un événement" data-act="navsearch"></label>
    <button class="btn btn-primary btn-sm" data-go="S04">Se connecter</button>
    <button class="burger" data-act="burger" aria-label="Menu" aria-expanded="${S.navOpen}">${ic('menu', 26)}</button></nav>`;
}
function footer() {
  return `<footer class="foot"><div>${logoImg(54)}<p style="opacity:.8;max-width:34ch">Le sport comme moteur de la jeunesse gabonaise.</p></div>
  <div><h4>Plateforme</h4><button data-go="S02">Événements</button><button data-go="S04">Se connecter</button><button data-act="faq">Aide et FAQ</button></div>
  <div><h4>Contact officiel</h4><a href="mailto:sporting241contact@gmail.com">sporting241contact@gmail.com</a><a href="tel:+24162978604">+241 62 97 86 04</a></div>
  <div class="legal">© 2026 Sporting 241 · Mentions légales · Politique de confidentialité · Conditions d’utilisation · Maquette de démonstration : données fictives</div></footer>`;
}
function flow(step, title, body, aside, opts = {}) {
  const bars = [1, 2, 3, 4].map(i => `<div class="st ${i < step ? 'done' : i === step ? 'cur' : ''}"></div>`).join('');
  return `<div class="flow"><div class="fhead"><button class="back" data-go="${opts.back || 'S03'}">${ic('chevron-left', 20)}Retour</button><span class="spacer"></span><span class="t">${esc(ev().name)}</span><span class="spacer"></span>${logoImg(36)}</div>
  <div class="fwrap ${aside ? '' : 'one'}"><div>${step ? `<div class="steplbl" aria-live="polite">Étape ${step} sur 4</div><div class="progress" role="progressbar" aria-valuemin="1" aria-valuemax="4" aria-valuenow="${step}">${bars}</div>` : ''}<h1 class="fh">${title}</h1><span class="tri"></span>${body}</div>${aside || ''}</div></div>`;
}
const BO_MENU = [['S12', 'Tableau de bord', 'layout-dashboard'], ['S13', 'Vérification', 'file-text', '4'], ['S15', 'Paiements', 'wallet', '2'], ['S16', 'Participants', 'users'], ['S17', 'Risques', 'triangle-alert'], ['S18', 'Communication', 'message-square'], ['S19', 'Planning', 'calendar'], ['S20', 'Nouvel événement', 'plus'], ['S23', 'Organisateurs tiers', 'building-2'], ['S24', 'Administration', 'settings']];
function bo(active, title, actions, body) {
  const allowed = id => S.role === 'all' || (SCREENS.find(s => s[0] === id) || [0, 0, 0, []])[3].includes(S.role) || (id === '' );
  const items = BO_MENU.filter(m => allowed(m[0]) || m[0] === active).map(m => `<button class="${m[0] === active || (active === 'S14' && m[0] === 'S13') ? 'on' : ''}" data-go="${m[0]}">${ic(m[2], 20)}${m[1]}${m[3] ? `<span class="nb">${m[3]}</span>` : ''}</button>`).join('');
  return `<div class="bo"><aside class="menu" aria-label="Menu du back-office"><div class="lg">${logoImg(34)}<span>Event Sport</span></div>${items}<div class="who">${ic('user', 14)} Richard N. · ${esc(ROLES.find(r => r[0] === S.role)?.[1] || 'Gestionnaire')}<br>Organisation : Sporting 241</div></aside>
  <main class="main"><div class="ph"><div><h1>${title}</h1><span class="tri" style="margin:8px 0 0"></span></div><span class="sp"></span>${actions || ''}</div>${body}</main></div>`;
}

/* ---------------- Écrans ---------------- */
function evCard(e) {
  const pct = e.total ? Math.round(e.taken / e.total * 100) : 0;
  const st = e.status === 'open' ? (pct > 85 ? ['b-gold', 'Presque complet'] : ['b-green', 'Ouvert']) : e.status === 'full' ? ['b-red', 'Complet'] : ['b-blue', 'Bientôt'];
  return `<button class="evc" data-ev="${e.id}"><div class="top"><span class="badge ${st[0]} sp">${st[1]}</span><span class="dt">${esc(e.name)}</span></div>
  <div class="bd"><div class="meta">${ic('calendar', 15)}${esc(e.date)}</div><div class="meta">${ic('map-pin', 15)}${esc(e.place)}</div><div class="meta">${ic('trophy', 15)}${esc(e.sport)}</div>
  <div class="gauge"><div class="t"><span>${e.status === 'soon' ? 'Ouverture prochaine' : `${e.total - e.taken} places restantes`}</span><span>${e.taken}/${e.total}</span></div><div class="bar ${pct > 85 ? '' : 'g'}"><i style="width:${pct}%"></i></div></div>
  <div class="price">À partir de ${fcfa(e.from)}</div></div></button>`;
}
const SIL = `<svg class="sil" viewBox="0 0 200 220" aria-hidden="true"><defs><linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4b6bd1"/><stop offset="1" stop-color="#16276b"/></linearGradient></defs><circle cx="100" cy="62" r="32" fill="url(#g1)"/><path d="M30 220c0-52 30-86 70-86s70 34 70 86z" fill="url(#g1)"/></svg>`;
const screen = {
  S01() {
    const up = window.EVENTS.slice(0, 3).map(evCard).join('');
    return `<div class="site">${pubNav('S01')}
    <section class="hero" aria-labelledby="h1"><i class="dots a"></i><i class="dots b"></i>
      <div class="txt"><span class="badge b-gold" style="background:rgba(252,171,10,.18);color:var(--gold)">${ic('zap', 13)}Inscriptions ouvertes</span><h1 id="h1" class="h-hero" style="margin-top:14px"><span class="nw">Inscris-toi.</span><br>Joue.<br><span style="color:var(--gold)">Gagne.</span></h1>
      <p>Choisis ton événement, inscris-toi depuis ton téléphone, paie en Mobile Money et reçois ton billet QR. Sans file d’attente, sans papier perdu.</p>
      <div class="ctas"><button class="btn btn-primary" data-go="S02">Voir les événements ${ic('arrow-right', 18)}</button><button class="btn btn-secondary on-dark" data-act="how">Comment ça marche</button></div></div>
      <div class="art"><div class="ring2"></div><div class="ring"></div><div class="photo"><span class="cap">Emplacement de la photo réelle d’un sportif de Sporting 241</span>${SIL}</div></div></section>
    <div class="counters"><div class="counter"><div class="v" data-count="62">0</div><div class="l">inscrits cette saison</div></div><div class="counter"><div class="v" data-count="3">0</div><div class="l">événements ouverts</div></div><div class="counter"><div class="v" data-count="1">0</div><div class="l">club partenaire</div></div></div>
    <section class="sect light" id="how"><h2 class="h-sec">Comment ça marche</h2><span class="tri"></span>
      <div class="steps"><div class="stepc"><span class="n">1</span><div class="ico">${ic('search', 24)}</div><h3 class="h-sub">Choisis</h3><p class="muted small" style="margin-top:6px">Trouve l’événement et la catégorie qui te correspond.</p></div>
      <div class="stepc"><span class="n">2</span><div class="ico">${ic('smartphone', 24)}</div><h3 class="h-sub">Inscris-toi</h3><p class="muted small" style="margin-top:6px">Un téléphone suffit. Dépose tes documents en photo et paie en Mobile Money.</p></div>
      <div class="stepc"><span class="n">3</span><div class="ico">${ic('qr-code', 24)}</div><h3 class="h-sub">Reçois ton billet</h3><p class="muted small" style="margin-top:6px">Ton QR code te fait entrer en quelques secondes, même sans réseau.</p></div></div></section>
    <section class="sect light" style="padding-top:0"><h2 class="h-sec">Prochains événements</h2><span class="tri"></span><div class="evgrid">${up}</div></section>
    <section class="sect light" style="padding-top:0"><h2 class="h-sec" style="font-size:22px">Ils nous font confiance</h2><div class="partners"><div>Logo partenaire à insérer</div><div>Logo partenaire à insérer</div><div>Logo partenaire à insérer</div><div>Logo partenaire à insérer</div></div></section>
    ${footer()}</div>`;
  },
  S02() {
    const sports = ['Tous', ...new Set(window.EVENTS.map(e => e.sport))];
    const list = window.EVENTS.filter(e => S.sport === 'Tous' || e.sport === S.sport);
    return `<div class="site">${pubNav('S02')}<section class="sect light" style="min-height:560px"><h1 class="h-sec">Tous les événements</h1><span class="tri"></span>
    <div class="filters" role="group" aria-label="Filtrer par sport">${sports.map(s => `<button class="fchip" data-sport="${s}" aria-pressed="${S.sport === s}">${s}</button>`).join('')}</div>
    <div class="evgrid">${list.length ? list.map(evCard).join('') : `<div class="card" style="grid-column:1/-1">${ic('info', 18)} Aucun événement pour ce filtre.</div>`}</div></section>${footer()}</div>`;
  },
  S03() {
    const e = ev(); const left = e.total - e.taken; const pct = Math.round(e.taken / e.total * 100);
    const cats = e.cats.length ? e.cats.map(c => { const r = c.quota - c.taken; return `<div class="cat"><div class="nm">${c.label}<div class="small muted" style="font-weight:400">${c.min} à ${c.max} ans au 5 décembre 2026</div></div><span class="badge ${r < 5 ? 'b-gold' : 'b-green'}">${r} places</span><span class="pr">${fcfa(c.price)}</span></div>`; }).join('') : `<div class="alert al-info">${ic('info', 18)}Les catégories seront publiées à l’ouverture des inscriptions.</div>`;
    const cta = e.status === 'open' ? `<button class="btn btn-primary" data-go="S04">S’inscrire ${ic('arrow-right', 18)}</button>` : e.status === 'full' ? `<button class="btn btn-secondary" data-act="waitlist">Liste d’attente <span class="vbadge">V1</span></button>` : `<button class="btn btn-secondary" data-act="remind">Me prévenir par SMS</button>`;
    return `<div class="site">${pubNav('S03')}<section class="evhead"><i class="dots b"></i><button class="btn-ghost" style="color:#fff;padding-left:0" data-go="S02">${ic('chevron-left', 18)}Tous les événements</button>
      <div style="margin-top:10px"><span class="badge b-gold" style="background:rgba(252,171,10,.18);color:var(--gold)">${esc(e.sport)}</span></div><h1 class="h-hero" style="font-size:clamp(30px,7cqi,56px);margin-top:10px">${esc(e.name)}</h1>
      <div class="infostrip"><div><small>Quand</small>${esc(e.date)}</div><div><small>Où</small>${esc(e.place)}</div><div><small>Tarif</small>À partir de ${fcfa(e.from)}</div><div><small>Places</small>${e.status === 'soon' ? 'Bientôt' : left + ' restantes sur ' + e.total}</div></div>
      <div style="margin-top:20px">${cta}</div></section>
    <section class="sect light"><div style="max-width:860px"><h2 class="h-sec">À propos</h2><span class="tri"></span><p>${esc(e.desc)} ${esc(e.span)}.</p>
      <h2 class="h-sec" style="margin-top:32px;font-size:26px">Catégories et tarifs</h2><span class="tri"></span><div class="catlist">${cats}</div>
      <h2 class="h-sec" style="margin-top:32px;font-size:26px">Documents à prévoir</h2><span class="tri"></span><ul style="padding-left:20px"><li>Acte de naissance ou pièce d’identité</li><li>Pour un mineur : autorisation parentale et pièce d’identité du parent</li><li>Une photo d’identité (facultative)</li></ul>
      <h2 class="h-sec" style="margin-top:32px;font-size:26px">Questions fréquentes</h2><span class="tri"></span>
      <details class="faq"><summary>Comment payer ?</summary><p>Par Airtel Money ou Moov Money depuis ton téléphone, ou en espèces au guichet le jour de l’inscription.</p></details>
      <details class="faq"><summary>Je n’ai pas de smartphone. Que faire ?</summary><p>Un agent peut t’inscrire au guichet et te remettre un billet imprimé.</p></details>
      <details class="faq"><summary>Puis-je me faire rembourser ?</summary><p>Oui, selon la politique de l’événement, affichée avant le paiement.</p></details>
      <details class="faq"><summary>Mon enfant a moins de 18 ans.</summary><p>Un parent ou tuteur crée le compte, donne son consentement et dépose les documents.</p></details></div></section>
    <div class="stickybar"><div style="flex:1"><div class="small muted">À partir de</div><b>${fcfa(e.from)}</b></div>${e.status === 'open' ? `<button class="btn btn-primary" data-go="S04">S’inscrire</button>` : ''}</div>${footer()}</div>`;
  },
  S04() {
    const body = !S.otpStep ? `<div class="card"><div class="field"><label for="tel">Ton numéro de téléphone</label><div class="phone"><span class="pre">+241</span><input id="tel" class="input" inputmode="numeric" autocomplete="tel-national" maxlength="11" placeholder="07 12 34 56" data-bind="tel" value="${esc(R.tel)}"></div><span class="help">Nous t’envoyons un code par SMS. Aucun mot de passe à retenir.</span><span class="errmsg" id="telerr" hidden>${ic('circle-alert', 14)}Entre un numéro à 8 chiffres.</span></div>
      <button class="btn btn-primary btn-block" data-act="sendotp">Recevoir mon code</button><p class="small muted" style="margin-top:12px">En continuant, tu acceptes les conditions d’utilisation et la politique de confidentialité.</p></div>`
      : `<div class="card"><p>Code envoyé au <b>+241 ${esc(R.tel || '07 12 34 56')}</b>. <button class="btn-ghost" style="min-height:0;padding:0" data-act="editphone">Modifier</button></p>
      <div class="otp" role="group" aria-label="Code à 6 chiffres">${[0, 1, 2, 3, 4, 5].map(i => `<input inputmode="numeric" maxlength="1" aria-label="Chiffre ${i + 1}" data-otp="${i}">`).join('')}</div>
      <div class="alert al-info" style="margin-bottom:14px">${ic('info', 18)}Démonstration : le code est 123456.</div><span class="errmsg" id="otperr" hidden>${ic('circle-alert', 14)}Code incorrect. Il te reste 4 essais.</span>
      <button class="btn btn-primary btn-block" data-act="verifyotp" style="margin-top:10px">Valider</button><p class="small muted" style="margin-top:12px;text-align:center">Pas reçu ? <button class="btn-ghost" style="min-height:0;padding:0" data-act="resend">Renvoyer le code (30 s)</button></p></div>`;
    return flow(0, 'Connexion', body, null, { back: 'S03' });
  },
  S05() {
    const a = ageAt(R.birth); const minor = isMinor(); const c = catFor(a);
    const body = `<div class="seg" role="group" aria-label="Qui inscris-tu ?" style="margin-bottom:16px"><button data-who="adult" aria-pressed="${R.who === 'adult'}">Je m’inscris</button><button data-who="minor" aria-pressed="${R.who === 'minor'}">J’inscris mon enfant</button></div>
    ${R.who === 'minor' ? `<div class="alert al-info" style="margin-bottom:16px">${ic('shield-check', 18)}<div><b>Tu es le parent ou tuteur.</b> Tu donnes ton accord, tu déposes les documents et tu reçois tous les messages.</div></div>` : ''}
    <div class="card"><div class="row"><div class="field"><label for="ln">Nom</label><input id="ln" class="input" data-bind="last" value="${esc(R.last)}" autocomplete="family-name"></div><div class="field"><label for="fn">Prénom</label><input id="fn" class="input" data-bind="first" value="${esc(R.first)}" autocomplete="given-name"></div></div>
    <div class="field"><label for="bd">Date de naissance ${R.who === 'minor' ? 'de l’enfant' : ''}</label><input id="bd" type="date" class="input" data-bind="birth" data-rerender="1" value="${R.birth}"><span class="help">Âge au 5 décembre 2026 : <b>${a ?? '?'} ans</b></span></div>
    ${a !== null && a < 18 && R.who === 'adult' ? `<div class="alert al-warn" style="margin-bottom:16px">${ic('triangle-alert', 18)}<div>Cette personne a moins de 18 ans. Un parent ou tuteur doit finaliser l’inscription.<br><button class="btn-ghost" style="padding:4px 0;min-height:0" data-who="minor">Passer en mode parent</button></div></div>` : ''}
    <div class="row"><div class="field"><label for="ecn">Contact d’urgence (nom)</label><input id="ecn" class="input" data-bind="ecName" value="${esc(R.ecName)}"></div><div class="field"><label for="ect">Téléphone d’urgence</label><input id="ect" class="input" inputmode="numeric" data-bind="ecTel" placeholder="06 00 00 00" value="${esc(R.ecTel)}"></div></div>
    ${!c ? `<div class="alert al-err">${ic('circle-x', 18)}<div><b>Aucune catégorie ne correspond à ${a} ans</b> pour cet événement. Consulte les autres événements.<br><button class="btn-ghost" style="padding:4px 0;min-height:0" data-go="S02">Voir les autres événements</button></div></div>` : ''}
    <button class="btn btn-primary btn-block" data-go="${c ? 'S06' : 'S05'}" ${c ? '' : 'disabled'} style="margin-top:8px">Continuer</button></div>`;
    return flow(1, minor ? 'Informations de l’enfant' : 'Tes informations', body, summary(), { back: 'S04' });
  },
  S06() {
    const a = ageAt(R.birth); const c = catFor(a); const minor = isMinor();
    const body = `<div class="card"><div class="alert al-ok" style="margin-bottom:16px">${ic('circle-check', 18)}<div>Né(e) le ${new Date(R.birth).toLocaleDateString('fr-FR')} : <b>${a} ans</b>, catégorie <b>${c ? c.label : '—'}</b> (calculée automatiquement).</div></div>
    <h2 class="h-sub">Récapitulatif</h2><div class="stack" style="margin:10px 0 14px"><div class="insc" style="margin:0">${ic('trophy', 22)}<div class="inf"><b>${esc(ev().name)}</b><div class="small muted">${esc(ev().date)} · ${esc(ev().place)}</div></div></div></div>
    <label class="check"><input type="checkbox" data-chk="reg" ${R.c.reg ? 'checked' : ''}><span>J’ai lu et j’accepte le <a href="#" data-act="rules" style="color:var(--royal)">règlement de l’événement</a>, y compris la politique de remboursement.</span></label>
    ${minor ? `<label class="check"><input type="checkbox" data-chk="parent" ${R.c.parent ? 'checked' : ''}><span>Je suis le parent ou le tuteur légal et j’autorise la participation de l’enfant.</span></label>` : ''}
    <div class="alert al-info" style="margin:12px 0 16px">${ic('lock', 18)}<div>Les données sont utilisées uniquement pour l’inscription et la sécurité de l’événement.</div></div>
    <button class="btn btn-primary btn-block" data-go="S11" ${(R.c.reg && (!minor || R.c.parent)) ? '' : 'disabled'}>Continuer vers les documents</button></div>`;
    return flow(2, 'Catégorie et récapitulatif', body, summary(), { back: 'S05' });
  },
  S11() {
    const minor = isMinor(); const d = R.docs;
    const slot = (k, t, h, ico) => `<div class="upl ${d[k] ? 'done' : ''}"><div class="ico">${ic(d[k] ? 'check' : ico, 22)}</div><div class="tx"><b>${t}</b><div class="small muted">${d[k] ? (k + '_' + 'photo.jpg · 380 Ko (compressé)') : h}</div></div><button class="btn ${d[k] ? 'btn-secondary' : 'btn-primary'} btn-sm" data-doc="${k}">${d[k] ? 'Reprendre' : `${ic('camera', 16)}Prendre une photo`}</button></div>`;
    const need = minor ? d.id && d.auth : d.id;
    const body = `<div class="alert al-info" style="margin-bottom:16px">${ic('info', 18)}<div><b>Conseil :</b> bien éclairé, sans reflet, document entier visible. Le fichier est compressé automatiquement.</div></div>
    ${slot('id', minor ? 'Acte de naissance de l’enfant' : 'Pièce d’identité ou acte de naissance', 'Photo, galerie ou PDF · JPG, PNG, PDF', 'id-card')}
    ${minor ? slot('auth', 'Autorisation parentale + pièce du parent', 'Modèle à télécharger puis signé', 'file-text') : ''}${slot('photo', 'Photo d’identité (facultatif)', 'Pour le badge', 'image')}
    ${minor ? `<label class="check"><input type="checkbox" data-chk="image" ${R.c.image ? 'checked' : ''}><span>J’autorise l’utilisation de l’image de mon enfant (photos et vidéos de l’événement). <b>Facultatif</b> et retirable à tout moment.</span></label>` : ''}
    <button class="btn btn-primary btn-block" data-go="S07" ${need ? '' : 'disabled'} style="margin-top:12px">Continuer vers le paiement</button>
    <button class="btn btn-ghost btn-block" data-go="S07" style="margin-top:6px">Je déposerai mes documents plus tard</button>
    ${need ? '' : `<p class="small muted" style="text-align:center;margin-top:6px">Ton billet restera en attente tant que les documents ne sont pas validés.</p>`}`;
    return flow(3, 'Documents', body, summary(), { back: 'S06' });
  },
  S07() {
    const c = catFor(ageAt(R.birth)) || ev().cats[0]; const fees = 0;
    const op = (k, nm, col, d) => `<button class="opt" data-op="${k}" aria-pressed="${R.op === k}"><span class="lg" style="background:${col}">${nm.split(' ').map(w => w[0]).join('')}</span><span style="flex:1"><b>${nm}</b><div class="small muted">${d}</div></span>${R.op === k ? ic('circle-check', 22) : ''}</button>`;
    const body = `<div style="margin-bottom:14px"><span class="timer">${ic('timer', 16)}Place réservée : <span data-countdown>15:00</span></span></div>
    ${op('airtel', 'Airtel Money', '#E40000', 'Confirmation sur ton téléphone')}${op('moov', 'Moov Money', '#0057B8', 'Confirmation sur ton téléphone')}${op('cash', 'Payer au guichet', '#00873A', 'La place est gardée. Paie en espèces à l’accueil.')}
    ${R.op !== 'cash' ? `<div class="field" style="margin-top:14px"><label for="pt">Numéro ${R.op === 'airtel' ? 'Airtel' : 'Moov'} Money</label><div class="phone"><span class="pre">+241</span><input id="pt" class="input" inputmode="numeric" data-bind="payTel" placeholder="07 12 34 56" value="${esc(R.payTel || R.tel)}"></div></div>` : ''}
    <div class="alert al-info" style="margin:12px 0">${ic('shield-check', 18)}<div>Tu confirmes avec ton code secret sur ton téléphone. Nous ne le voyons jamais.</div></div>
    <button class="btn btn-primary btn-block" data-act="pay">${R.op === 'cash' ? 'Réserver et payer au guichet' : `Payer ${fcfa(c.price)}`}</button>`;
    return flow(4, 'Paiement', body, summary(), { back: 'S11' });
  },
  S08() {
    const st = R.payState; const c = catFor(ageAt(R.birth)) || ev().cats[0];
    const steps = ['Demande envoyée à l’opérateur', 'Confirme sur ton téléphone', 'Vérification du paiement'];
    let body;
    if (st === 'pending') body = `<div class="card"><div class="bigico" style="background:var(--amber-bg);color:var(--amber)">${ic('smartphone', 44, 'pulse')}</div><h2 class="h-sub" style="text-align:center">Confirme le paiement sur ton téléphone</h2><p class="muted" style="text-align:center;margin:6px 0 16px">Cela peut prendre une minute. Ne ferme pas cette page.</p><div aria-live="polite">${steps.map((s, i) => `<div class="paystep ${i === 0 ? 'ok' : i === 1 ? 'on' : ''}"><span class="dot">${i === 0 ? ic('check', 16) : i === 1 ? ic('refresh-cw', 15, 'spin') : ''}</span>${s}</div>`).join('')}</div><button class="btn btn-ghost btn-block" data-act="changeop" style="margin-top:8px">Changer de mode de paiement</button></div>`;
    const res = { ok: ['var(--green-bg)', 'var(--green)', 'circle-check', 'Paiement reçu', `Ton paiement de ${fcfa(c.price)} est bien reçu. Ton reçu est envoyé par SMS.`, 'Voir mon billet', 'S09'], fail: ['var(--red-bg)', 'var(--red)', 'circle-x', 'Le paiement n’a pas abouti', 'Vérifie ton solde et réessaie. Ta place est toujours réservée.', 'Réessayer', 'S07'], expired: ['#EAEDF3', '#3b4252', 'timer', 'Délai dépassé', 'Ta place n’est plus réservée. Tu peux reprendre ton inscription.', 'Reprendre l’inscription', 'S06'], uncertain: ['var(--blue-bg)', 'var(--royal)', 'clock', 'Nous vérifions ton paiement', 'Tu seras prévenu par SMS. Ne paie pas une deuxième fois.', 'Voir mes inscriptions', 'S10'] };
    if (st !== 'pending') { const x = res[st === 'success' ? 'ok' : st === 'refuse' ? 'fail' : st]; body = `<div class="card" style="text-align:center"><div class="bigico" style="background:${x[0]};color:${x[1]}">${ic(x[2], 48)}</div><h2 class="h-sub">${x[3]}</h2><p class="muted" style="margin:6px 0 18px">${x[4]}</p><button class="btn btn-primary btn-block" data-go="${x[6]}">${x[5]}</button>${st === 'refuse' ? '<button class="btn btn-ghost btn-block" data-act="help" style="margin-top:6px">Contacter l’aide</button>' : ''}</div>`; }
    return flow(4, 'Suivi du paiement', body, summary(), { back: 'S07' });
  },
  S09() {
    const e = ev(); const c = catFor(ageAt(R.birth)) || e.cats[0]; const ok = S.ticketValid;
    const body = `<div class="ticket"><div class="th">${logoImg(34)}<div class="small" style="opacity:.8">Billet officiel</div><div class="h-sub" style="font-style:italic;text-transform:uppercase;font-size:22px;line-height:1.1">${esc(e.name)}</div></div>
    <div class="tq ${ok ? '' : 'pend'}"><div class="qr" data-qr="ES1.B-7F3A9C.S1.v1.${'x'.repeat(8)}"></div>${ok ? `<span class="badge b-green">${ic('circle-check', 13)}Billet actif</span>` : `<div class="lock">${ic('lock', 30)}Billet en attente<span class="small" style="font-weight:400;color:var(--ink)">L’autorisation parentale est en cours de vérification.</span></div><span class="badge b-gold">${ic('clock', 13)}En attente</span>`}<span class="small muted">À présenter à l’entrée, même sans réseau</span></div>
    <div class="tf"><div><small>Participant</small><b>${esc(R.first)} ${esc(R.last)}</b></div><div><small>Catégorie</small><b>${c ? c.label : ''}</b></div><div><small>Date</small><b>${esc(e.date.replace('Samedi ', 'Sam. '))}</b></div><div><small>Lieu</small><b>${esc(e.place)}</b></div><div><small>N° de billet</small><b>ES-0412-S1</b></div><div><small>Reçu</small><b>R-2026-00418</b></div></div></div>
    <div style="max-width:420px;margin:16px auto 0" class="stack"><button class="btn btn-primary btn-block" data-act="dlticket">${ic('download', 18)}Télécharger le billet</button><button class="btn btn-secondary btn-block" data-act="wa">${ic('share-2', 18)}Partager sur WhatsApp</button><button class="btn btn-ghost btn-block" data-go="S10">Voir mes inscriptions</button></div>`;
    return flow(0, 'Ton billet', body, null, { back: 'S10' });
  },
  S10() {
    const e = ev(); const c = catFor(ageAt(R.birth)) || e.cats[0];
    const body = `<div class="tabs" role="tablist"><button role="tab" aria-selected="${S.tab === 'upcoming'}" data-tab="upcoming">À venir</button><button role="tab" aria-selected="${S.tab === 'past'}" data-tab="past">Passées</button><button role="tab" aria-selected="false" data-act="team">Mon équipe <span class="vbadge">V1</span></button></div>
    ${S.tab === 'upcoming' ? `<div class="insc">${ic('trophy', 26)}<div class="inf"><b>${esc(e.name)}</b><div class="small muted">${esc(R.first)} ${esc(R.last)} · ${c ? c.label : ''}</div><div style="margin-top:6px">${S.cancelAsked ? badge('annulee') : S.ticketValid ? badge('validee') : badge('docs')}</div><div class="small" style="margin-top:6px"><b>Action :</b> ${S.cancelAsked ? 'Demande d’annulation envoyée. Réponse sous 48 h.' : S.ticketValid ? 'Viens avec ton billet.' : 'Nous vérifions tes documents.'}</div></div><div class="acts"><button class="btn btn-primary btn-sm" data-go="S09">${ic('qr-code', 16)}Billet</button>${S.cancelAsked ? '' : '<button class="btn btn-secondary btn-sm" data-act="cancel">Annuler</button>'}</div></div>
    <div class="insc">${ic('baby', 26)}<div class="inf"><b>Ajouter un enfant</b><div class="small muted">Inscris un autre enfant depuis le même compte.</div></div><button class="btn btn-secondary btn-sm" data-go="S05">${ic('plus', 16)}Ajouter</button></div>` : `<div class="card flat" style="text-align:center">${ic('history', 28)}<p class="muted" style="margin-top:8px">Aucune inscription passée.</p></div>`}`;
    return flow(0, 'Mes inscriptions', body, null, { back: 'S01' });
  },
  S12() {
    const pts = [4, 7, 11, 9, 14, 18, 22, 17]; const max = 24; const W = 520, H = 160;
    const path = pts.map((v, i) => `${i ? 'L' : 'M'}${20 + i * (W - 40) / (pts.length - 1)},${H - 20 - v / max * (H - 40)}`).join(' ');
    const e = ev();
    const todo = [['var(--red)', 'Paiement en attente depuis 34 min (TX-90815)', 'S15'], ['var(--red)', 'Écart de montant à résoudre (TX-90814)', 'S15'], ['var(--gold)', '4 documents à valider', 'S13'], ['var(--gold)', 'Registre de risques : 2 risques critiques sans plan B activé', 'S17'], ['var(--royal)', 'Préparer le rappel J-3 (15 dossiers incomplets)', 'S18']];
    return bo('S12', 'Tableau de bord', `<span class="badge b-green">${ic('wifi', 13)}En direct</span><button class="btn btn-primary btn-sm" data-act="export">${ic('download', 16)}Exporter</button>`,
      `<p class="muted" style="margin:-8px 0 16px">${esc(e.name)} · ${esc(e.date)}</p><div class="kpis"><div class="kpi"><div class="v">62</div><div class="l">Inscrits</div><div class="d">+9 aujourd’hui</div></div><div class="kpi"><div class="v">54</div><div class="l">Payés</div><div class="d">87 %</div></div><div class="kpi"><div class="v" style="color:var(--amber)">4</div><div class="l">Documents à valider</div></div><div class="kpi"><div class="v">38</div><div class="l">Places restantes</div><div class="d" style="color:var(--amber)">sur 100</div></div></div>
      <div class="grid2" style="margin-top:16px"><div class="card chartbox"><h2 class="h-sub">Inscriptions par jour</h2><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Courbe des inscriptions, en hausse"><path d="${path} L${W - 20},${H - 20} L20,${H - 20} Z" fill="rgba(0,58,155,.1)"/><path d="${path}" fill="none" stroke="#003A9B" stroke-width="3" stroke-linejoin="round"/>${pts.map((v, i) => `<circle cx="${20 + i * (W - 40) / (pts.length - 1)}" cy="${H - 20 - v / max * (H - 40)}" r="4" fill="#FCAB0A" stroke="#000C30" stroke-width="1.5"/>`).join('')}</svg>
      <h2 class="h-sub" style="margin-top:8px">Par catégorie</h2><div class="cats">${e.cats.map(c => `<div class="r"><span>${c.label}</span><div class="bar"><i style="width:${c.taken / c.quota * 100}%"></i></div><b>${c.taken}/${c.quota}</b></div>`).join('')}</div></div>
      <div class="card"><h2 class="h-sub">À traiter</h2>${todo.map(t => `<button class="todo" data-go="${t[2]}"><span class="pr" style="background:${t[0]}"></span><span style="flex:1">${t[1]}</span>${ic('chevron-right', 18)}</button>`).join('')}</div></div>`);
  },
  S13() {
    const rows = S.queue.map(q => `<tr class="click" data-open="${q.id}"><td data-l="Dossier"><b>${q.who}</b><div class="small muted">${q.id}</div></td><td data-l="Catégorie">${q.cat}</td><td data-l="Pièces">${q.type}</td><td data-l="Attente">${q.wait}</td><td data-l="Alerte">${q.warn ? `<span class="badge b-gold">${ic('triangle-alert', 13)}Écart d’âge</span>` : '<span class="muted">—</span>'}</td><td>${ic('chevron-right', 18)}</td></tr>`).join('');
    return bo('S13', 'File de vérification', `<span class="badge b-gold">${S.queue.length} dossiers en attente</span>`, S.queue.length ? `<div class="tscroll"><table class="tbl resp"><thead><tr><th>Dossier</th><th>Catégorie</th><th>Pièces</th><th>Attente</th><th>Alerte</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><p class="small muted" style="margin-top:10px">Triés par ancienneté. Délai cible : 12 heures ouvrées.</p>` : `<div class="card" style="text-align:center">${ic('circle-check', 40)}<h2 class="h-sub" style="margin-top:8px">Tout est à jour</h2><p class="muted">Aucun dossier en attente de vérification.</p><button class="btn btn-secondary btn-sm" data-act="resetq" style="margin-top:10px">Recharger les dossiers de démonstration</button></div>`);
  },
  S14() {
    const q = S.queue.find(x => x.id === S.viewerId) || S.queue[0];
    if (!q) return screen.S13();
    const a = q.age; const diff = q.docAge !== q.age;
    return bo('S14', 'Dossier ' + q.id, `<button class="btn btn-secondary btn-sm" data-go="S13">${ic('chevron-left', 16)}Retour à la file</button>`, `<div class="grid2"><div><div class="viewer"><div class="vtools"><button data-act="zoomin" aria-label="Zoom avant">${ic('zoom-in', 20)}</button><button data-act="zoomout" aria-label="Zoom arrière">${ic('zoom-out', 20)}</button><button data-act="rot" aria-label="Rotation">${ic('rotate-cw', 20)}</button></div>
      <div class="doc" style="transform:scale(${S.zoom}) rotate(${S.rot}deg)"><div class="hd"><span>RÉPUBLIQUE GABONAISE</span><span>ACTE DE NAISSANCE</span></div><div class="ph1">${ic('user', 36)}</div><div class="tx"><b>${q.who.toUpperCase()}</b><br>Né(e) le ${q.decl}<br>à Libreville<br>Fils/Fille de : ••• •••••</div><div class="ln1" style="clear:both"></div><div class="ln1" style="width:80%"></div><div class="ln1" style="width:60%"></div></div></div><p class="small muted" style="margin-top:8px">Document fictif de démonstration.</p></div>
      <div class="stack"><div class="card"><h2 class="h-sub">Contrôles</h2><div class="kv" style="margin:8px 0"><div class="ln" style="display:flex;justify-content:space-between;padding:6px 0"><span class="muted">Âge déclaré</span><b>${a} ans (né(e) le ${q.decl})</b></div><div style="display:flex;justify-content:space-between;padding:6px 0"><span class="muted">Âge sur le document</span><b>${q.docAge} ans</b></div><div style="display:flex;justify-content:space-between;padding:6px 0"><span class="muted">Catégorie</span><b>${q.cat}</b></div></div>
      ${diff ? `<div class="alert al-warn">${ic('triangle-alert', 18)}<div><b>Écart d’âge détecté.</b> Vérifie la date sur le document avant de valider.</div></div>` : `<div class="alert al-ok">${ic('circle-check', 18)}Âge cohérent avec le document.</div>`}
      <div style="margin-top:12px"><label class="check"><input type="checkbox" class="chk"> Document lisible</label><label class="check"><input type="checkbox" class="chk"> Nom conforme</label><label class="check"><input type="checkbox" class="chk"> Date de naissance conforme</label><label class="check"><input type="checkbox" class="chk"> Signature du parent présente</label></div></div>
      <div class="row"><button class="btn btn-green" data-act="approve">${ic('check', 18)}Valider</button><button class="btn btn-danger" data-act="reject">${ic('circle-x', 18)}Refuser</button></div></div></div>`);
  },
  S15() {
    const f = S.txFilter; const list = S.txns.filter(t => f === 'all' || (f === 'issue' ? ['ecart', 'attente', 'echoue'].includes(t.st) : t.st === f));
    const bd = { confirme: ['b-green', 'Confirmé', 'circle-check'], ecart: ['b-gold', 'Écart', 'triangle-alert'], attente: ['b-blue', 'En attente', 'clock'], echoue: ['b-red', 'Échoué', 'circle-x'], rembourse: ['b-gray', 'Remboursé', 'refresh-cw'] };
    const rows = list.map(t => { const b = bd[t.st]; return `<tr class="${t.st === 'ecart' ? 'warnrow' : ''}"><td data-l="Réf."><b>${t.id}</b><div class="small muted">${t.at}</div></td><td data-l="Participant">${t.who}</td><td data-l="Mode">${t.op}</td><td data-l="Montant"><b>${fcfa(t.amt)}</b></td><td data-l="Statut"><span class="badge ${b[0]}">${ic(b[2], 13)}${b[1]}</span>${t.note ? `<div class="small muted">${t.note}</div>` : ''}</td><td data-l="Action">${t.st === 'ecart' ? `<button class="btn btn-secondary btn-sm" data-tx="${t.id}" data-do="fix">Résoudre</button>` : t.st === 'attente' ? `<button class="btn btn-secondary btn-sm" data-tx="${t.id}" data-do="catch">Rattraper</button>` : t.st === 'confirme' ? `<button class="btn btn-ghost btn-sm" data-tx="${t.id}" data-do="refund">Rembourser</button>` : ''}</td></tr>`; }).join('');
    const sum = S.txns.filter(t => t.st === 'confirme').reduce((s, t) => s + t.amt, 0);
    return bo('S15', 'Paiements et caisse', `<button class="btn btn-primary btn-sm" data-act="export">${ic('download', 16)}Export CSV</button>`, `<div class="kpis" style="margin-bottom:16px"><div class="kpi"><div class="v">${fcfa(sum)}</div><div class="l">Encaissé et confirmé</div></div><div class="kpi"><div class="v" style="color:var(--amber)">${S.txns.filter(t => t.st === 'ecart').length}</div><div class="l">Écarts</div></div><div class="kpi"><div class="v">${S.txns.filter(t => t.st === 'attente').length}</div><div class="l">En attente</div></div><div class="kpi"><div class="v">92 %</div><div class="l">Taux de succès</div></div></div>
      <div class="filters" style="margin-top:0" role="group" aria-label="Filtrer">${[['all', 'Tous'], ['issue', 'À traiter'], ['confirme', 'Confirmés'], ['echoue', 'Échoués']].map(x => `<button class="fchip" style="border-color:var(--line);color:var(--ink);background:#fff" data-txf="${x[0]}" aria-pressed="${f === x[0]}">${x[1]}</button>`).join('')}</div>
      <div class="tscroll" style="margin-top:10px"><table class="tbl resp"><thead><tr><th>Réf.</th><th>Participant</th><th>Mode</th><th>Montant</th><th>Statut</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`);
  },
  S16() {
    const q = S.pf.q.toLowerCase(); const list = window.PARTICIPANTS.filter(p => (S.pf.st === 'all' || p.statut === S.pf.st) && (`${p.nom} ${p.prenom} ${p.tel}`.toLowerCase().includes(q)));
    const rows = list.map(p => `<tr><td data-l="Participant"><b>${p.nom} ${p.prenom}</b><div class="small muted">${p.id} · ${p.age} ans</div></td><td data-l="Catégorie">${p.cat}</td><td data-l="Statut">${badge(p.statut)}</td><td data-l="Paiement">${p.paye ? '<span class="badge b-green">Payé</span>' : '<span class="badge b-gold">À payer</span>'}</td><td data-l="Téléphone">${p.tel}</td></tr>`).join('');
    return bo('S16', 'Participants', `<button class="btn btn-secondary btn-sm" data-act="emarg">${ic('printer', 16)}Feuille d’émargement</button><button class="btn btn-primary btn-sm" data-act="export">${ic('download', 16)}Exporter</button>`, `<div class="row" style="margin-bottom:12px"><label class="searchbox" style="display:flex;align-items:center;gap:8px;border:2px solid var(--line);border-radius:var(--pill);padding:0 16px;background:#fff;min-height:48px;flex:2 1 220px">${ic('search', 18)}<span class="sr">Rechercher</span><input type="search" placeholder="Nom, prénom, téléphone" style="border:0;outline:0;width:100%;font-size:15px" data-pfq value="${esc(S.pf.q)}"></label>
      <select class="select" data-pfs aria-label="Statut" style="flex:1 1 180px"><option value="all">Tous les statuts</option>${['validee', 'docs', 'refusee', 'attente'].map(s => `<option value="${s}" ${S.pf.st === s ? 'selected' : ''}>${window.STATUS[s][2]}</option>`).join('')}</select></div>
      <div class="tscroll"><table class="tbl resp"><thead><tr><th>Participant</th><th>Catégorie</th><th>Statut</th><th>Paiement</th><th>Téléphone</th></tr></thead><tbody>${rows || `<tr><td colspan="5" class="muted" style="padding:20px">Aucun résultat.</td></tr>`}</tbody></table></div>`);
  },
  S17() {
    const col = s => s >= 15 ? '#B42318' : s >= 10 ? '#C26A00' : s >= 5 ? '#8A7A00' : '#3F7D4E';
    let cells = '';
    for (let p = 5; p >= 1; p--) { cells += `<div class="ax">${p}</div>`; for (let i = 1; i <= 5; i++) { const n = window.RISKS.filter(r => r.p === p && r.i === i).length; const sel = S.riskCell === `${p}-${i}`; cells += `<button class="cell" style="background:${col(p * i)}" data-cell="${p}-${i}" aria-pressed="${sel}" aria-label="Probabilité ${p}, impact ${i}, ${n} risques">${n || ''}</button>`; } }
    const shown = S.riskCell ? window.RISKS.filter(r => `${r.p}-${r.i}` === S.riskCell) : [...window.RISKS].sort((a, b) => b.p * b.i - a.p * a.i).slice(0, 6);
    const lvl = s => s >= 15 ? ['b-red', 'Critique'] : s >= 10 ? ['b-gold', 'Élevé'] : ['b-blue', 'Moyen'];
    return bo('S17', 'Registre de risques', `<span class="vbadge" style="font-size:12px;padding:3px 12px">V1</span><button class="btn btn-primary btn-sm" data-act="addrisk">${ic('plus', 16)}Ajouter un risque</button>`, `<div class="grid2"><div class="card"><h2 class="h-sub">Matrice probabilité × impact</h2><p class="small muted" style="margin-bottom:10px">Clique sur une case pour filtrer.</p><div class="matrix">${cells}<div></div>${[1, 2, 3, 4, 5].map(i => `<div class="ax">${i}</div>`).join('')}</div><p class="small muted" style="text-align:center;margin-top:6px">Impact →  (ordonnée : probabilité)</p></div>
      <div class="card"><h2 class="h-sub">${S.riskCell ? 'Risques de la case ' + S.riskCell : 'Risques prioritaires'}</h2>${shown.length ? shown.map(r => { const s = r.p * r.i; const l = lvl(s); return `<div style="padding:12px 0;border-bottom:1px solid var(--line)"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b>${r.id}</b><span class="badge ${l[0]}">${l[1]} · ${s}</span></div><div style="margin:4px 0">${r.t}</div><div class="small muted">Plan B : ${r.plan}</div>${S.planB[r.id] ? `<div class="alert al-ok" style="margin-top:8px">${ic('circle-check', 16)}Plan B activé et diffusé aux équipes.</div>` : `<button class="btn btn-secondary btn-sm" style="margin-top:8px" data-planb="${r.id}">${ic('zap', 15)}Activer le plan B</button>`}</div>`; }).join('') : `<p class="muted">Aucun risque dans cette case.</p>`}</div></div>`);
  },
  S18() {
    const tpl = { rappel: ['Rappel J-3', { tu: 'Rappel : il manque encore un document pour finaliser ton inscription à la Weekend Cup 2026. Dépose-le avant le jeudi 3 décembre : {lien}. Sporting 241.', vous: 'Rappel : il manque un document pour finaliser l’inscription de {prénom_enfant} à la Weekend Cup 2026. Merci de le déposer avant le jeudi 3 décembre : {lien}. Contact : +241 62 97 86 04.' }], planning: ['Changement de planning', { tu: 'Changement de planning : ton match de la Weekend Cup 2026 est avancé à 10 h. Sporting 241.', vous: 'Changement de planning : le match de {prénom_enfant} est avancé à 10 h. Sporting 241.' }] };
    const seg = { incomplets: ['Dossiers incomplets', 15], u13: ['Catégorie U13 à U15', 24], tous: ['Tous les inscrits', 62], vide: ['Aucun (segment vide)', 0] };
    const t = tpl[S.comm.tpl]; const sg = seg[S.comm.seg]; const cost = sg[1] * 15;
    return bo('S18', 'Communication', `<span class="vbadge" style="font-size:12px;padding:3px 12px">V1</span>`, `<div class="grid2"><div class="card"><div class="field"><label for="tp">Modèle</label><select id="tp" class="select" data-comm="tpl">${Object.entries(tpl).map(([k, v]) => `<option value="${k}" ${S.comm.tpl === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select></div>
      <div class="field"><label for="sg">Destinataires</label><select id="sg" class="select" data-comm="seg">${Object.entries(seg).map(([k, v]) => `<option value="${k}" ${S.comm.seg === k ? 'selected' : ''}>${v[0]} (${v[1]})</option>`).join('')}</select></div>
      <div class="field"><span class="lbl">Registre</span><div class="seg"><button data-reg="tu" aria-pressed="${S.comm.reg === 'tu'}">Tutoiement (jeunes)</button><button data-reg="vous" aria-pressed="${S.comm.reg === 'vous'}">Vouvoiement (parents)</button></div></div>
      <div class="alert al-info">${ic('banknote', 18)}<div>Coût estimé : <b>${fcfa(cost)}</b> (${sg[1]} SMS, tarif de démonstration)</div></div><div class="alert al-warn" style="margin-top:10px">${ic('lock', 18)}Message de service : envoyé même sans consentement promotionnel.</div>
      <button class="btn btn-primary btn-block" style="margin-top:14px" data-act="sendmsg" ${sg[1] ? '' : 'disabled'}>${ic('send', 18)}Envoyer à ${sg[1]} personnes</button></div>
      <div class="card"><h2 class="h-sub">Aperçu</h2><p class="small muted" style="margin:4px 0 12px">Sans émoji, conforme à la charte.</p><div class="phone-bubble">${esc(t[1][S.comm.reg])}</div></div></div>`);
  },
  S19() {
    const slots = [['08:00', [['Poule A', 'Les Lions vs AS Océan'], ['Poule B', 'Étoile vs FC Nzeng'], null]], ['09:00', [['Poule A', 'FC Nzeng vs Les Lions', 'conf'], null, ['Poule C', 'Aiglons vs Panthères']]], ['10:00', [null, ['Poule B', 'AS Océan vs Étoile'], ['Poule C', 'Panthères vs Lions']]]];
    const chk = [['Sonorisation confirmée', true], ['Médailles et trophées livrés', true], ['Eau (120 bouteilles)', false], ['Équipe de secours confirmée', true], ['Arbitres (4) confirmés', false]];
    return bo('S19', 'Planning et logistique', `<span class="vbadge" style="font-size:12px;padding:3px 12px">V1</span><button class="btn btn-primary btn-sm" data-act="publish">Publier le planning</button>`, `<div class="alert al-err" style="margin-bottom:14px">${ic('triangle-alert', 18)}<div><b>1 conflit détecté :</b> Les Lions jouent sur deux terrains à 09:00 (Terrain 1 et Terrain 3 en même temps).</div></div>
      <div class="grid2"><div class="card"><h2 class="h-sub">Samedi 5 décembre</h2><div class="sched" style="margin-top:10px"><div></div><div class="h">Terrain 1</div><div class="h">Terrain 2</div><div class="h">Terrain 3</div>${slots.map(r => `<div class="tm">${r[0]}</div>${r[1].map(s => s ? `<div class="slot ${s[2] || ''}"><b>${s[0]}</b><div>${s[1]}</div>${s[2] ? `<div class="small" style="color:var(--red);font-weight:700">${ic('triangle-alert', 13)} Conflit</div>` : ''}</div>` : '<div class="slot empty">Libre</div>').join('')}`).join('')}</div></div>
      <div class="card"><h2 class="h-sub">Check-list J-1</h2>${chk.map((c, i) => `<label class="check"><input type="checkbox" ${c[1] ? 'checked' : ''} data-act="chk"><span>${c[0]}</span></label>`).join('')}<div class="bar g" style="margin-top:10px"><i style="width:60%"></i></div><p class="small muted" style="margin-top:4px">3 sur 5 prêts</p></div></div>`);
  },
  S20() {
    const w = S.wiz; const bars = [1, 2, 3].map(i => `<div class="st ${i < w.step ? 'done' : i === w.step ? 'cur' : ''}"></div>`).join('');
    const f = {
      1: `<div class="field"><label for="wn">Nom de l’événement</label><input id="wn" class="input" data-wiz="name" value="${esc(w.name)}"></div><div class="row"><div class="field"><label for="ws">Sport</label><select id="ws" class="select" data-wiz="sport">${['Football', 'Basketball', 'Arts martiaux', 'Athlétisme'].map(s => `<option ${w.sport === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div><div class="field"><label for="wd">Date</label><input id="wd" type="date" class="input" data-wiz="date" value="${w.date}"></div></div><div class="field"><label for="wp">Lieu</label><input id="wp" class="input" data-wiz="place" value="${esc(w.place)}"></div>`,
      2: `<div class="row"><div class="field"><label for="wa">Âge minimum</label><input id="wa" type="number" class="input" data-wiz="minAge" value="${w.minAge}"></div><div class="field"><label for="wb">Âge maximum</label><input id="wb" type="number" class="input" data-wiz="maxAge" value="${w.maxAge}"></div></div><div class="row"><div class="field"><label for="wq">Places</label><input id="wq" type="number" class="input" data-wiz="quota" value="${w.quota}"></div><div class="field"><label for="wc">Prix (FCFA)</label><input id="wc" type="number" step="500" class="input" data-wiz="price" value="${w.price}"><span class="help">Montant entier, sans décimales.</span></div></div>`,
      3: `<p class="muted" style="margin-bottom:10px">Pièces exigées pour cette catégorie :</p><label class="check"><input type="checkbox" data-wizd="id" ${w.docs.id ? 'checked' : ''}><span>Acte de naissance ou pièce d’identité</span></label><label class="check"><input type="checkbox" data-wizd="auth" ${w.docs.auth ? 'checked' : ''}><span>Autorisation parentale (mineurs)</span></label><label class="check"><input type="checkbox" data-wizd="med" ${w.docs.med ? 'checked' : ''}><span>Certificat médical</span></label><label class="check"><input type="checkbox" checked disabled><span>Acceptation du règlement (obligatoire)</span></label>`,
    }[w.step];
    const prev = `<div class="wizard-prev"><div class="small muted" style="margin-bottom:6px">Aperçu public</div><div class="evc" style="pointer-events:none"><div class="top"><span class="badge b-green sp">Ouvert</span><span class="dt">${esc(w.name || 'Nom de l’événement')}</span></div><div class="bd"><div class="meta">${ic('calendar', 15)}${w.date ? new Date(w.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : ''}</div><div class="meta">${ic('map-pin', 15)}${esc(w.place)}</div><div class="meta">${ic('trophy', 15)}${esc(w.sport)} · ${w.minAge} à ${w.maxAge} ans</div><div class="gauge"><div class="t"><span>${w.quota} places</span><span>0/${w.quota}</span></div><div class="bar g"><i style="width:0"></i></div></div><div class="price">À partir de ${fcfa(+w.price || 0)}</div></div></div></div>`;
    return bo('S20', 'Nouvel événement', '', `<div class="grid2"><div class="card"><div class="steplbl">Étape ${w.step} sur 3 : ${['Informations', 'Catégories et tarifs', 'Documents et règlement'][w.step - 1]}</div><div class="progress">${bars}</div>${f}<div class="row" style="margin-top:8px">${w.step > 1 ? `<button class="btn btn-secondary" data-wiznav="-1">Retour</button>` : ''}${w.step < 3 ? `<button class="btn btn-primary" data-wiznav="1">Continuer</button>` : `<button class="btn btn-primary" data-act="publishev">${ic('check', 18)}Publier l’événement</button>`}</div></div>${prev}</div>`);
  },
  S21() {
    const d = S.door; const off = S.offline; const r = d.result;
    const res = r ? { ok: ['ok', 'circle-check', 'Valide', 'Mba Obiang Junior', 'U16 à U18 · Billet ES-0412-S1'], dup: ['dup', 'circle-x', 'Déjà utilisé', 'Nzamba Grâce', 'Premier passage à 08:42 · Porte A'], bad: ['bad', 'circle-x', 'Billet invalide', 'Signature non reconnue', 'Ce QR n’a pas été émis par Event Sport'], wait: ['wait', 'clock', 'En attente', 'Essono Marie', 'Autorisation parentale non validée'] }[r] : null;
    return `<div class="door"><div class="dhead">${logoImg(30)}<b style="font-size:14px">Accueil · Porte A</b><span class="spacer"></span><span class="net ${off ? 'off' : 'on'}">${ic(off ? 'wifi-off' : 'wifi', 14)}${off ? 'Hors ligne' : 'En ligne'}${d.pending ? ` · ${d.pending} en attente` : ''}</span></div>
    <div class="dtabs" role="tablist"><button role="tab" aria-selected="true">Scanner</button><button role="tab" aria-selected="false" data-go="S22">Rechercher</button></div>
    <div class="cam"><div class="fr"></div><div class="scanline"></div><span style="position:absolute;bottom:12px;font-size:12px;opacity:.8">Place le QR code dans le cadre</span></div>
    <div class="cnts"><div><b>${d.in}</b><small>Entrés</small></div><div><b>${d.exp - d.in}</b><small>Attendus</small></div><div><b>${Math.round(d.in / d.exp * 100)} %</b><small>Présence</small></div></div>
    <div class="sim"><div class="simt">Démonstration : simuler un scan</div><button data-scan="ok" style="border-color:#2fbf71">${ic('circle-check', 16)} Billet valide</button><button data-scan="dup" style="border-color:#ff6b5e">${ic('circle-x', 16)} Déjà utilisé</button><button data-scan="bad" style="border-color:#ff6b5e">${ic('triangle-alert', 16)} QR invalide</button><button data-scan="wait" style="border-color:#ffb347">${ic('clock', 16)} En attente</button></div>
    ${off ? `<p class="small" style="padding:0 14px 16px;opacity:.8">${ic('info', 14)} Mode hors ligne : la signature est vérifiée sur l’appareil, les scans sont enregistrés puis envoyés au retour du réseau.</p>` : ''}
    ${res ? `<div class="result ${res[0]}" role="alert"><div class="rico">${ic(res[1], 80)}</div><h2>${res[2]}</h2><div class="who">${res[3]}</div><div>${res[4]}</div>${off && r === 'ok' ? `<div class="badge b-gold" style="margin-top:6px">${ic('clock', 13)}Scan enregistré hors ligne</div>` : ''}<button class="btn btn-primary" data-act="nextscan">Scan suivant</button></div>` : ''}</div>`;
  },
  S22() {
    const d = S.door; const q = d.q.toLowerCase(); const list = window.PARTICIPANTS.filter(p => `${p.nom} ${p.prenom} ${p.tel} ${p.id}`.toLowerCase().includes(q));
    const tabs = [['search', 'Recherche'], ['regul', `À régulariser (${d.regul.length})`], ['sync', 'Synchronisation']];
    let body = '';
    if (d.tab === 'search') body = `<div class="dlist"><label class="sr" for="dq">Nom, téléphone ou numéro de billet</label><input id="dq" class="input" type="search" placeholder="Nom, téléphone ou n° de billet" data-dq value="${esc(d.q)}" style="margin-bottom:10px">${list.map(p => `<div class="p"><div class="nm"><b>${p.nom} ${p.prenom}</b><small>${p.id} · ${p.cat}</small></div>${badge(p.statut)}<button class="btn btn-primary btn-sm" data-manual="${p.id}">Entrée</button></div>`).join('') || '<p style="opacity:.7">Aucun résultat.</p>'}</div>`;
    if (d.tab === 'regul') body = `<div class="dlist">${d.regul.length ? d.regul.map(x => `<div class="p"><div class="nm"><b>${x.t}</b><small>${x.w}</small></div><button class="btn btn-primary btn-sm" data-regul="${x.id}">${x.a}</button></div>`).join('') : '<div class="p">Rien à régulariser.</div>'}</div>`;
    if (d.tab === 'sync') body = `<div class="dlist"><div class="p"><div class="nm"><b>${d.pending} scan${d.pending > 1 ? 's' : ''} en attente d’envoi</b><small>Dernière synchronisation : ${S.offline ? 'il y a 2 h 10' : 'à l’instant'}</small></div><span class="net ${S.offline ? 'off' : 'on'}">${ic(S.offline ? 'wifi-off' : 'wifi', 14)}${S.offline ? 'Hors ligne' : 'En ligne'}</span></div><button class="btn btn-primary btn-block" data-act="sync" ${S.offline || !d.pending ? 'disabled' : ''}>${ic('refresh-cw', 18)}Synchroniser maintenant</button>${S.offline ? `<p class="small" style="margin-top:10px;opacity:.8">Active « En ligne » dans la barre du haut pour simuler le retour du réseau.</p>` : ''}${d.synced ? `<div class="alert al-ok" style="margin-top:12px">${ic('circle-check', 18)}<div>${d.synced}</div></div>` : ''}</div>`;
    return `<div class="door"><div class="dhead"><button data-go="S21" aria-label="Retour au scan" style="color:#fff">${ic('chevron-left', 22)}</button>${logoImg(30)}<b style="font-size:14px">Accueil · Porte A</b><span class="spacer"></span><span class="net ${S.offline ? 'off' : 'on'}">${ic(S.offline ? 'wifi-off' : 'wifi', 14)}${S.offline ? 'Hors ligne' : 'En ligne'}</span></div>
    <div class="dtabs" role="tablist">${tabs.map(t => `<button role="tab" aria-selected="${d.tab === t[0]}" data-dtab="${t[0]}" style="font-size:13px">${t[1]}</button>`).join('')}</div><div style="padding-top:14px">${body}</div></div>`;
  },
  S23() {
    const cm = S.commission; const base = 2500000; const fee = Math.round(base * 0.015);
    return bo('S23', 'Organisateurs tiers', `<span class="vbadge" style="font-size:12px;padding:3px 12px">V2</span>`, `<div class="grid2"><div class="card"><h2 class="h-sub">Demandes et organisateurs</h2>${S.partner.map((p, i) => `<div class="insc" style="margin:10px 0 0">${ic('building-2', 24)}<div class="inf"><b>${p.n}</b><div class="small muted">${p.e}</div></div><span class="badge ${p.s === 'Validé' ? 'b-green' : 'b-gold'}">${p.s}</span>${p.s !== 'Validé' ? `<button class="btn btn-primary btn-sm" data-partner="${i}">Valider</button>` : ''}</div>`).join('')}</div>
      <div class="card"><h2 class="h-sub">Commission</h2><div class="field" style="margin-top:10px"><label for="cm">Taux : <b>${cm} %</b></label><input id="cm" type="range" min="2" max="12" value="${cm}" data-comm-rate style="width:100%;accent-color:var(--royal)"></div>
      <div class="small muted" style="margin-bottom:8px">Exemple : 500 inscrits à 5 000 FCFA (hypothèses)</div>${[['Encaissé', base], ['Frais d’opérateur (1,5 %)', -fee], ['Commission Event Sport', Math.round(base * cm / 100)], ['Reversé à l’organisateur', base - fee - Math.round(base * cm / 100)]].map(r => `<div style="display:flex;justify-content:space-between;gap:12px;padding:7px 0;border-bottom:1px dashed var(--line)"><span>${r[0]}</span><b>${fcfa(r[1])}</b></div>`).join('')}<p class="small muted" style="margin-top:8px">Base de calcul et délai de reversement à valider (RG-23).</p></div></div>`);
  },
  S24() {
    const t = S.admTab;
    let body = '';
    if (t === 'audit') body = `<div class="tscroll"><table class="tbl resp"><thead><tr><th>Heure</th><th>Rôle</th><th>Action</th><th>Objet</th><th>Origine</th></tr></thead><tbody>${window.AUDIT.map(a => `<tr><td data-l="Heure">${a[0]}</td><td data-l="Rôle"><span class="badge b-blue">${a[1]}</span></td><td data-l="Action">${a[2]}</td><td data-l="Objet">${a[3]}</td><td data-l="Origine" class="muted">${a[4]}</td></tr>`).join('')}</tbody></table></div><p class="small muted" style="margin-top:8px">Journal non modifiable, conservé 12 mois.</p>`;
    if (t === 'users') body = `<div class="tscroll"><table class="tbl resp"><thead><tr><th>Utilisateur</th><th>Rôle</th><th>2FA</th><th>État</th></tr></thead><tbody>${[['Richard N.', 'Admin', true], ['Lucas E.', 'Gestionnaire', true], ['Awa K.', 'Finance', true], ['Marc O.', 'Vérificateur', false], ['Agent accueil 1', 'Accueil', false]].map(u => `<tr><td data-l="Utilisateur"><b>${u[0]}</b></td><td data-l="Rôle"><span class="badge b-blue">${u[1]}</span></td><td data-l="2FA">${u[2] ? `<span class="badge b-green">${ic('shield-check', 13)}Activé</span>` : '<span class="muted">Non requis</span>'}</td><td data-l="État"><span class="badge b-green">Actif</span></td></tr>`).join('')}</tbody></table></div>`;
    if (t === 'set') body = `<div class="card" style="max-width:560px"><div class="field"><label for="fr">Frais de service par inscription</label><select id="fr" class="select"><option>Inclus dans le prix</option><option>Ajoutés au prix</option></select></div><div class="field"><label for="dl">Délai de réservation de place (minutes)</label><input id="dl" class="input" type="number" value="15"></div><div class="field"><label for="rt">Suppression des documents après l’événement (jours)</label><input id="rt" class="input" type="number" value="30"></div><div class="alert al-ok" style="margin-bottom:14px">${ic('circle-check', 18)}<div>Dernière sauvegarde : aujourd’hui 03:00 · Dernier test de restauration : il y a 12 jours</div></div><button class="btn btn-primary" data-act="saved">Enregistrer</button></div>`;
    return bo('S24', 'Administration et audit', '', `<div class="tabs" role="tablist">${[['audit', 'Journal d’audit'], ['users', 'Utilisateurs et rôles'], ['set', 'Paramètres et sauvegardes']].map(x => `<button role="tab" aria-selected="${t === x[0]}" data-adm="${x[0]}">${x[1]}</button>`).join('')}</div>${body}`);
  },
};
function summary() {
  const e = ev(); const c = catFor(ageAt(R.birth)) || e.cats[0]; const price = c ? c.price : e.from;
  return `<aside class="card sumcard" aria-label="Récapitulatif"><h2 class="h-sub">Ton inscription</h2><span class="tri" style="margin:6px 0 10px"></span><div class="ln"><span class="muted">Événement</span><b style="text-align:right">${esc(e.name)}</b></div><div class="ln"><span class="muted">Participant</span><b>${esc(R.first)} ${esc(R.last)}</b></div><div class="ln"><span class="muted">Catégorie</span><b>${c ? c.label : '—'}</b></div><div class="ln"><span class="muted">Frais de service</span><b>Inclus</b></div><div class="tot"><span>Total</span><span>${fcfa(price)}</span></div></aside>`;
}

/* ---------------- Rendu et shell ---------------- */
function sidebar() {
  const groups = [...new Set(SCREENS.map(s => s[2]))];
  return groups.map(g => { const items = SCREENS.filter(s => s[2] === g && (S.role === 'all' || s[3].includes(S.role))); if (!items.length) return ''; return `<h3>${g}</h3>` + items.map(s => `<button data-go="${s[0]}" ${S.screen === s[0] ? 'aria-current="true"' : ''}><span class="sid">${s[0]}</span>${s[1]}${s[4] ? `<span class="tag">${s[4]}</span>` : ''}</button>`).join(''); }).join('');
}
function notesPanel() {
  const meta = SCREENS.find(s => s[0] === S.screen); const n = window.NOTES[S.screen] || {};
  let ctl = '';
  if (n.sc) ctl += `<h2>Scénario de paiement</h2><div class="ctl">${[['success', 'Succès'], ['refuse', 'Refusé'], ['expired', 'Expiré'], ['uncertain', 'Incertain']].map(x => `<button data-sc="${x[0]}" aria-pressed="${S.scenario === x[0]}">${x[1]}</button>`).join('')}</div><p class="ref" style="margin-top:6px">Puis clique sur « Payer » en S07, ou rejoue ici :</p><div class="ctl"><button data-act="replaypay">Rejouer le paiement</button></div>`;
  if (n.toggle) ctl += `<h2>État du billet</h2><div class="ctl"><button data-tk="1" aria-pressed="${S.ticketValid}">Actif</button><button data-tk="0" aria-pressed="${!S.ticketValid}">En attente (mineur)</button></div>`;
  if (n.sim) ctl += `<h2>Réseau</h2><div class="ctl"><button data-net="on" aria-pressed="${!S.offline}">En ligne</button><button data-net="off" aria-pressed="${S.offline}">Hors ligne</button></div>`;
  return `<span class="sidtag">${meta[0]}</span><div class="ttl">${meta[1]}</div>${meta[4] ? `<span class="badge b-v" style="margin-top:4px">Livraison ${meta[4]}</span>` : ''}
  <h2>Objectif</h2><p>${n.o || ''}</p><h2>Règles et comportements</h2><ul>${(n.r || []).map(x => `<li>${x}</li>`).join('')}</ul><h2>États à tester</h2><ul>${(n.s || []).map(x => `<li>${x}</li>`).join('')}</ul>${ctl}<h2>Référence</h2><p class="ref">Cahier des charges : ${n.ref || ''}<br>Rôles : ${meta[3].map(r => ROLES.find(x => x[0] === r)?.[1]).join(', ')}</p>
  <p class="ref" style="margin-top:14px">Maquette interactive avec données fictives. Le comportement réel est défini par le cahier des charges.</p>`;
}
function render(keepScroll) {
  const dev = $('.device'); const sc = dev ? dev.scrollTop : 0; const stg = $('.stage'); const ss = stg ? stg.scrollTop : 0;
  const kind = kindOf(S.screen);
  document.title = `${S.screen} ${SCREENS.find(s => s[0] === S.screen)[1]} · Maquette Event Sport`;
  $('#app').innerHTML = `<div class="shell ${S.notes ? 'shownotes' : ''} ${S.nav ? 'shownav' : ''}">
    <header class="topbar"><button class="chip menu-btn" data-act="togglenav" aria-label="Liste des écrans">${ic('menu', 18)}</button><div class="brand">${logoImg(34)}<div>Event Sport<small>Maquette interactive · v1.0 · données fictives</small></div></div><span class="spacer"></span>
      <div class="tgroup"><span class="tlabel">Rôle</span><select class="chip" data-role aria-label="Rôle" style="background:#10204f">${ROLES.map(r => `<option value="${r[0]}" ${S.role === r[0] ? 'selected' : ''}>${r[1]}</option>`).join('')}</select></div>
      <div class="tgroup"><span class="tlabel">Appareil</span>${[['mobile', 'smartphone', 'Mobile'], ['tablet', 'layout-dashboard', 'Tablette'], ['desktop', 'building-2', 'Bureau']].map(d => `<button class="chip" data-dev="${d[0]}" aria-pressed="${S.device === d[0]}">${ic(d[1], 15)}<span class="hide-s">${d[2]}</span></button>`).join('')}</div>
      <div class="tgroup"><button class="chip" data-act="togglenet" aria-pressed="${S.offline}">${ic(S.offline ? 'wifi-off' : 'wifi', 15)}${S.offline ? 'Hors ligne' : 'En ligne'}</button><button class="chip" data-act="togglenotes" aria-pressed="${S.notes}">${ic('clipboard-list', 15)}Notes</button></div></header>
    <nav class="side" aria-label="Liste des écrans">${sidebar()}</nav>
    <main class="stage"><div class="device ${S.device}" id="device">${screen[S.screen]()}</div></main>
    <aside class="notes" aria-label="Notes de conception">${notesPanel()}</aside></div>`;
  const d2 = $('.device'); if (keepScroll && d2) { d2.scrollTop = sc; } if (keepScroll && $('.stage')) $('.stage').scrollTop = ss;
  post();
}
let timer;
function post() {
  $$('[data-qr]').forEach(el => { try { const qr = qrcode(0, 'M'); qr.addData(el.dataset.qr + Math.random().toString(36).slice(2, 6)); qr.make(); el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); } catch (e) { el.textContent = 'QR'; } });
  $$('[data-count]').forEach(el => { const to = +el.dataset.count; const red = matchMedia('(prefers-reduced-motion:reduce)').matches; if (red) { el.textContent = to; return; } const t0 = performance.now(); (function f(t) { const p = Math.min(1, (t - t0) / 900); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0); });
  tick();
  if (S.screen === 'S08' && R.payState === 'pending') { clearTimeout(S.payT); S.payT = setTimeout(() => { if (R.payState === 'pending') { R.payState = S.scenario; if (S.screen === 'S08') render(); } }, 3200); }
}
function tick() { const left = Math.max(0, Math.round((R.expire - Date.now()) / 1000)); const t = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0'); $$('[data-countdown]').forEach(e => e.textContent = t); }
setInterval(tick, 1000);
function go(id) { if (!screen[id]) return; S.screen = id; S.nav = false; S.navOpen = false; if (id === 'S04') { S.otpStep = false; } if (id === 'S07') { R.expire = Date.now() + 15 * 60000; R.payState = 'pending'; } if (id === 'S08') { R.payState = 'pending'; } render(); const d = $('.device'); if (d) d.scrollTop = 0; const st = $('.stage'); if (st) st.scrollTop = 0; }
window.__go = go; window.__S = S;

/* ---------------- Événements ---------------- */
function modal(html) { const m = document.createElement('div'); m.className = 'modal-bg'; m.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`; document.body.appendChild(m); const f = m.querySelector('button,input,select'); f && f.focus(); m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) m.remove(); }); document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { m.remove(); document.removeEventListener('keydown', k); } }); return m; }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-go],[data-act],[data-ev],[data-sport],[data-who],[data-op],[data-doc],[data-chk],[data-tab],[data-open],[data-txf],[data-tx],[data-cell],[data-planb],[data-reg],[data-wiznav],[data-scan],[data-dtab],[data-manual],[data-regul],[data-partner],[data-adm],[data-sc],[data-tk],[data-net],[data-dev]');
  if (!t) return; const D = t.dataset;
  if (D.go) { if (t.disabled) return; return go(D.go); }
  if (D.ev) { S.eventId = D.ev; return go('S03'); }
  if (D.sport) { S.sport = D.sport; return render(true); }
  if (D.who) { R.who = D.who; R.birth = D.who === 'minor' ? '2012-08-02' : '2004-03-12'; R.first = D.who === 'minor' ? 'Dylan' : 'Prisca'; R.last = D.who === 'minor' ? 'Mouketou' : 'Obame'; return render(true); }
  if (D.op) { R.op = D.op; return render(true); }
  if (D.doc) { R.docs[D.doc] = !R.docs[D.doc] || true; toast('Photo ajoutée et compressée (380 Ko)'); return render(true); }
  if (D.chk) { R.c[D.chk] = t.checked; return render(true); }
  if (D.tab) { S.tab = D.tab; return render(true); }
  if (D.open) { S.viewerId = D.open; S.zoom = 1; S.rot = 0; return go('S14'); }
  if (D.txf) { S.txFilter = D.txf; return render(true); }
  if (D.tx) { const x = S.txns.find(a => a.id === D.tx); if (D.do === 'fix') { x.st = 'confirme'; x.note = ''; toast('Écart résolu : complément de 500 FCFA enregistré'); } if (D.do === 'catch') { x.st = 'confirme'; x.note = ''; toast('Paiement rattrapé après vérification chez l’agrégateur'); } if (D.do === 'refund') { return modal(`<h3>Rembourser ${x.who} ?</h3><p class="muted">Montant : <b>${fcfa(x.amt)}</b>. Action réservée à Finance, tracée dans le journal d’audit.</p><div class="field" style="margin-top:12px"><label for="mt">Motif</label><select id="mt" class="select"><option>Annulation par l’organisateur</option><option>Demande avant J-7</option><option>Motif médical justifié</option></select></div><div class="acts"><button class="btn btn-secondary" data-close>Annuler</button><button class="btn btn-primary" data-close data-act="dorefund" data-id="${x.id}">Confirmer le remboursement</button></div>`); } return render(true); }
  if (D.cell) { S.riskCell = S.riskCell === D.cell ? null : D.cell; return render(true); }
  if (D.planb) { S.planB[D.planb] = true; toast('Plan B activé. Message diffusé aux équipes.', 'zap'); return render(true); }
  if (D.reg) { S.comm.reg = D.reg; return render(true); }
  if (D.wiznav) { S.wiz.step = Math.min(3, Math.max(1, S.wiz.step + +D.wiznav)); return render(true); }
  if (D.scan) { S.door.result = D.scan; vib(D.scan === 'ok' ? 80 : [60, 40, 60]); if (D.scan === 'ok') { S.door.in++; if (S.offline) S.door.pending++; } return render(true); }
  if (D.dtab) { S.door.tab = D.dtab; return render(true); }
  if (D.manual) { S.door.in++; if (S.offline) S.door.pending++; toast('Entrée enregistrée manuellement'); return render(true); }
  if (D.regul) { const x = S.door.regul.find(a => a.id == D.regul); S.door.regul = S.door.regul.filter(a => a.id != D.regul); toast(x.a === 'Appeler le parent' ? 'Parent contacté : régularisation notée' : 'Dossier régularisé'); return render(true); }
  if (D.partner) { S.partner[+D.partner].s = 'Validé'; toast('Organisateur validé. Contrat envoyé.'); return render(true); }
  if (D.adm) { S.admTab = D.adm; return render(true); }
  if (D.sc) { S.scenario = D.sc; return render(true); }
  if (D.tk) { S.ticketValid = D.tk === '1'; return render(true); }
  if (D.net) { S.offline = D.net === 'off'; return render(true); }
  if (D.dev) { S.device = D.dev; return render(true); }
  const a = D.act;
  const acts = {
    togglenotes() { S.notes = !S.notes; render(true); }, togglenav() { S.nav = !S.nav; render(true); }, togglenet() { S.offline = !S.offline; if (!S.offline && S.door.pending && S.screen !== 'S22') toast('Réseau rétabli : synchronisation possible'); render(true); },
    burger() { S.navOpen = !S.navOpen; render(true); }, how() { go('S01'); setTimeout(() => $('#how')?.scrollIntoView({ behavior: 'smooth' }), 50); }, faq() { go('S03'); }, contact() { modal(`<h3>Contact officiel</h3><p>sporting241contact@gmail.com<br>+241 62 97 86 04</p><div class="acts"><button class="btn btn-primary" data-close>Fermer</button></div>`); },
    sendotp() { const v = (R.tel || '').replace(/\D/g, ''); if (v.length < 8) { $('#telerr').hidden = false; $('#tel').classList.add('err'); $('#tel').focus(); return; } S.otpStep = true; render(true); },
    editphone() { S.otpStep = false; render(true); }, resend() { toast('Nouveau code envoyé'); }, verifyotp() { const code = $$('[data-otp]').map(i => i.value).join(''); if (code === '123456') { go('S05'); } else { $('#otperr').hidden = false; vib(120); } },
    pay() { if (R.op === 'cash') { R.payState = 'success'; toast('Place réservée. Paie au guichet avant la fin de la journée.'); S.ticketValid = false; return go('S10'); } if ((R.payTel || R.tel || '').replace(/\D/g, '').length < 8 && !R.payTel) { R.payTel = '07 12 34 56'; } R.payState = 'pending'; go('S08'); },
    changeop() { go('S07'); }, help() { modal(`<h3>Besoin d’aide ?</h3><p>Appelle le +241 62 97 86 04 ou écris à sporting241contact@gmail.com. Indique la référence de ta tentative.</p><div class="acts"><button class="btn btn-primary" data-close>Fermer</button></div>`); },
    replaypay() { R.payState = 'pending'; go('S08'); }, dlticket() { toast('Billet enregistré en image pour usage hors ligne', 'download'); }, wa() { toast('Lien du billet prêt à partager sur WhatsApp', 'share-2'); },
    cancel() { modal(`<h3>Demander l’annulation ?</h3><p class="muted">Selon la politique de l’événement (proposition : avant J-7, remboursement moins les frais d’opérateur). Une réponse te sera envoyée sous 48 h.</p><div class="acts"><button class="btn btn-secondary" data-close>Garder mon inscription</button><button class="btn btn-danger" data-close data-act="cancelok">Demander l’annulation</button></div>`); },
    cancelok() { S.cancelAsked = true; toast('Demande envoyée'); render(true); }, team() { toast('Gestion d’équipe : prévue en version V1', 'info'); }, waitlist() { toast('Liste d’attente : prévue en version V1', 'info'); }, remind() { toast('Tu seras prévenu par SMS à l’ouverture'); },
    rules() { modal(`<h3>Règlement (extrait)</h3><ul style="padding-left:18px"><li>Participation selon la catégorie d’âge</li><li>Documents exigés avant l’entrée</li><li>Remboursement selon la politique affichée</li><li>Respect des consignes de sécurité</li></ul><div class="acts"><button class="btn btn-primary" data-close>Fermer</button></div>`); },
    approve() { const q = S.viewerId; S.queue = S.queue.filter(x => x.id !== q); toast('Dossier validé. Billet activé, SMS envoyé.'); S.viewerId = (S.queue[0] || {}).id; go('S13'); },
    reject() { modal(`<h3>Refuser le dossier</h3><div class="field"><label for="mo">Motif (obligatoire)</label><select id="mo" class="select"><option value="">Choisir un motif</option><option>Document illisible</option><option>Nom non conforme</option><option>Date de naissance non conforme</option><option>Signature du parent manquante</option></select></div><div class="acts"><button class="btn btn-secondary" data-close>Annuler</button><button class="btn btn-danger" data-act="rejectok">Refuser et prévenir</button></div>`); },
    rejectok() { const sel = $('#mo'); if (!sel.value) { sel.style.borderColor = 'var(--red)'; sel.focus(); return; } document.querySelector('.modal-bg').remove(); S.queue = S.queue.filter(x => x.id !== S.viewerId); toast('Dossier refusé : SMS envoyé avec le motif', 'circle-x'); S.viewerId = (S.queue[0] || {}).id; go('S13'); },
    resetq() { S.queue = JSON.parse(JSON.stringify(window.QUEUE)); S.viewerId = S.queue[0].id; render(true); }, zoomin() { S.zoom = Math.min(2, S.zoom + .25); render(true); }, zoomout() { S.zoom = Math.max(.5, S.zoom - .25); render(true); }, rot() { S.rot = (S.rot + 90) % 360; render(true); },
    export() { toast('Export CSV généré (démonstration)', 'download'); }, emarg() { modal(`<h3>Feuille d’émargement</h3><p class="muted">Liste imprimable par catégorie, utilisable en secours si la plateforme est indisponible plus de 15 minutes.</p><div class="tscroll" style="margin-top:10px"><table class="tbl"><thead><tr><th>Nom</th><th>Catégorie</th><th>Signature</th></tr></thead><tbody>${window.PARTICIPANTS.slice(0, 5).map(p => `<tr><td>${p.nom} ${p.prenom}</td><td>${p.cat}</td><td></td></tr>`).join('')}</tbody></table></div><div class="acts"><button class="btn btn-secondary" data-close>Fermer</button><button class="btn btn-primary" data-close data-act="export">Imprimer</button></div>`); },
    dorefund() { const id = $('.modal-bg [data-id]')?.dataset.id; }, addrisk() { toast('Ajout depuis la bibliothèque de risques types'); }, sendmsg() { toast('Messages envoyés : suivi de livraison dans l’historique', 'send'); },
    publish() { toast('Conflit à résoudre avant publication', 'triangle-alert'); }, chk() {}, publishev() { toast('Événement publié (démonstration)'); go('S12'); },
    nextscan() { S.door.result = null; render(true); }, sync() { const n = S.door.pending; S.door.pending = 0; S.door.synced = `${n} scans envoyés. 1 doublon résolu : le plus ancien horodatage est retenu, un incident a été créé.`; render(true); },
    saved() { toast('Paramètres enregistrés et tracés dans le journal'); }, navsearch() {},
  };
  if (acts[a]) acts[a]();
});
document.addEventListener('input', e => {
  const t = e.target; const D = t.dataset;
  if (D.bind) { R[D.bind] = t.value; if (D.rerender) render(true); if (D.bind === 'tel') { const el = $('#telerr'); if (el && t.value.replace(/\D/g, '').length >= 8) { el.hidden = true; t.classList.remove('err'); } } }
  if (D.otp !== undefined) { t.value = t.value.replace(/\D/g, '').slice(0, 1); const n = +D.otp; if (t.value && n < 5) $(`[data-otp="${n + 1}"]`).focus(); }
  if (D.wiz) { S.wiz[D.wiz] = t.value; const k = D.wiz; if (['name', 'place', 'sport', 'date', 'minAge', 'maxAge', 'quota', 'price'].includes(k)) { const pos = t.selectionStart; render(true); const nt = $(`[data-wiz="${k}"]`); if (nt) { nt.focus(); try { nt.setSelectionRange(pos, pos); } catch (er) {} } } }
  if (D.pfq !== undefined) { S.pf.q = t.value; const pos = t.selectionStart; render(true); const n = $('[data-pfq]'); n.focus(); n.setSelectionRange(pos, pos); }
  if (D.dq !== undefined) { S.door.q = t.value; const pos = t.selectionStart; render(true); const n = $('[data-dq]'); n.focus(); n.setSelectionRange(pos, pos); }
  if (D.commRate !== undefined) { S.commission = +t.value; const pos = 0; render(true); const n = $('[data-comm-rate]'); n && n.focus(); }
});
document.addEventListener('change', e => {
  const t = e.target; const D = t.dataset;
  if (D.chk) { R.c[D.chk] = t.checked; render(true); }
  if (D.role !== undefined) { S.role = t.value; go(ROLE_HOME[S.role]); }
  if (D.pfs !== undefined) { S.pf.st = t.value; render(true); }
  if (D.comm) { S.comm[D.comm] = t.value; render(true); }
  if (D.wizd) { S.wiz.docs[D.wizd] = t.checked; }
});
document.addEventListener('keydown', e => { const t = e.target; if (t.dataset && t.dataset.otp !== undefined && e.key === 'Backspace' && !t.value) { const n = +t.dataset.otp; if (n > 0) $(`[data-otp="${n - 1}"]`).focus(); } });
document.addEventListener('paste', e => { const t = e.target; if (t.dataset && t.dataset.otp !== undefined) { const txt = (e.clipboardData.getData('text') || '').replace(/\D/g, '').slice(0, 6); if (txt.length > 1) { e.preventDefault(); $$('[data-otp]').forEach((i, k) => i.value = txt[k] || ''); } } });
S.device = innerWidth < 760 ? 'mobile' : 'desktop';
const hash = location.hash.replace('#', ''); if (hash && screen[hash.toUpperCase()]) S.screen = hash.toUpperCase();
window.addEventListener('hashchange', () => { const h = location.hash.replace('#', '').toUpperCase(); if (screen[h]) go(h); });
render();
})();
