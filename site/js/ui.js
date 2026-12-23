/* L'interface posée sur la table : bandeau, joueurs, bulles, menus, messages. Les panneaux et les fenêtres sont dans leurs propres fichiers. */
import * as T from './disposition.js';
import {ETAPES, SANS_JET, SORTES, VAL, CLE_MJ, REVOLTE, Moteur, assis, lisible, classement} from './moteur.js';
import {laque} from './pieces.js';
import {U, LOIN} from './scene.js';
import {FEUILLES} from './papiers.js';
import {bruit, reglerSon} from './sons.js';
import {$, h, pluriel, reglage} from './outils.js';
import {Panneaux} from './panneaux.js';
import {Fenetres} from './fenetres.js';

/* nom, centre, largeur et hauteur à montrer (mm), inclinaison */
export const VUES = [['Table', 0, 0, 3190, 1900, .62], ['Europe', -98, -426, 850, 610, .42], ['Afrique', -98, 303, 600, 850, .42], ['Asie', 657, -412, 650, 630, .42], ['Amériques', -754, -337, 455, 780, .42], ['Suivi', 534, 252, 650, 690, .4], ['Réserve', -935, 235, 420, 390, .5], ['Cartes', 1225, 415, 720, 990, .42], ['Traités', 1270, -400, 580, 680, .42]];
const NOMS_CASE = {p: 'Puissance', r: 'Revenu', t: 'Trésorerie', a1: 'Armée I', a2: 'Armée II', f1: 'Flotte I', f2: 'Flotte II'};
export {NOMS_CASE};

export class Ui {
  constructor(A) {
    this.A = A; this.nomsVus = reglage.lit('noms', false); this.muet = reglage.lit('muet', false); reglerSon(this.muet); this.caches = {}; this.fen = new Fenetres(A, this); this.pan = new Panneaux(A, this);
    VUES.forEach(([n], i) => $('#vues').append(h('button', {onclick: () => this.vue(i), title: `Touche ${i + 1}`}, n)));
    $('#actions').append(h('button', {onclick: () => this.des(1)}, 'Lancer un dé'), h('button', {onclick: () => this.des(2)}, 'Deux dés'), this.bNoms = h('button', {onclick: () => this.noms(), 'aria-pressed': String(this.nomsVus), title: 'Touche L'}, 'Noms'), this.bSon = h('button', {onclick: () => this.son()}, this.muet ? 'Son coupé' : 'Son'), document.fullscreenEnabled && h('button', {onclick: () => this.plein()}, 'Plein écran'), h('button', {onclick: () => this.fen.aide()}, 'Aide'), h('button', {onclick: () => A.quitte(), title: 'Revenir au menu ; ta place reste gardée'}, 'Quitter la partie')); for (const x of [...$('#actions').childNodes]) if (x.nodeType === 3) x.remove();
    $('#menu').addEventListener('keydown', e => { const L = [...$('#menu').querySelectorAll('button')], i = L.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length]?.focus(); } if (e.key === 'Escape') this.menu(null); });
    addEventListener('pointerdown', e => { if (!e.target.closest('#menu')) this.menu(null); }, true);
    this.lecture = new Moteur(A.D, A.index, null); this.cv = $('#noms'); this.cx = this.cv.getContext('2d');
  }
  get e() { return this.A.lien?.e; } get cle() { return this.A.moi?.cle; } get mj() { return this.cle === CLE_MJ; } get dyn() { return this.e?.joueurs?.[this.cle]?.d || null; }
  nomDyn(d) { return this.A.P.dyn[d]?.n || 'aucune dynastie'; }
  pd(d, cl = '') { const k = this.A.P.dyn[d]; return k ? h('span.pd' + cl, {style: `background:${k.col};color:${k.enc}`, 'aria-hidden': 'true'}, k.sig) : h('span.pd.vide' + cl, {'aria-hidden': 'true'}, '?'); }
  /* ---------- lectures de la table, gardées tant que rien ne change ---------- */
  garde(k, f) { const s = this.version || 0, c = this.caches[k]; if (c && c.s === s) return c.v; const v = f(); this.caches[k] = {s, v}; return v; }
  registre() { return this.garde('reg', () => { this.lecture.e = this.e; return this.lecture.registre(); }); }
  bilan() { return this.garde('bil', () => { this.lecture.e = this.e; return this.lecture.bilan(); }); }
  jouables() { return this.garde('jou', () => { this.lecture.e = this.e; return this.lecture.jouables(); }); }
  empereur() { return this.garde('emp', () => { this.lecture.e = this.e; const q = this.lecture.empereur(); return q && {...q, d: q.e ? this.e.dom[q.e] || null : null}; }); }
  hegemonie() { return this.garde('heg', () => { this.lecture.e = this.e; return this.lecture.hegemonie(this.bilan()); }); }
  assis() { return this.garde('ass', () => assis(this.e)); }
  classement() { return classement(this.e, this.bilan()); }
  /** Les comptes inscrits sur le plateau de suivi : une ligne par dynastie. */
  suivi() { return this.garde('sui', () => { const R = Array.from({length: T.LIGNES}, () => ({p: 0, r: 0, t: 0, a1: 0, a2: 0, f1: 0, f2: 0, al: [], ri: []})); for (const o of Object.values(this.e?.objets || {})) { const v = VAL[o.k]; if (!v && o.k !== 'pos' && o.k !== 'ter') continue; const s = T.caseSuivi(o.x, o.z); if (!s || s.r < 0) continue; if (v && s.k in R[s.r] && !Array.isArray(R[s.r][s.k])) R[s.r][s.k] += v; else if (!v && (s.k === 'al' || s.k === 'ri')) R[s.r][s.k].push(o); } return R; }); }
  ligne(d = this.dyn) { return d ? this.e.lignes.indexOf(d) : -1; }
  /** Rappelé à chaque changement de la table. */
  change() { this.version = (this.version || 0) + 1; if (this.att) return; this.att = requestAnimationFrame(() => { this.att = 0; this.dessine(); }); }
  dessine() { if (!this.e) return; this.haut(); this.joueurs(); this.pan.rafraichis(); this.nomsSales = 1; if (this.fixe) this.ficheCite(this.fixe.c, this.fixe.x, this.fixe.y); }
  ouvre() { for (const s of ['#haut', '#joueurs', '#tiroir', '#bas']) $(s).hidden = false; $('#accueil').hidden = true; this.dessine(); this.cadre(); }
  ferme() { for (const s of ['#haut', '#joueurs', '#tiroir', '#bas']) $(s).hidden = true; $('#accueil').hidden = false; this.cadre(); }
  /** La table se centre dans l'espace que laissent les panneaux. */
  cadre() { const t = $('#tiroir'), r = t.hidden || t.classList.contains('ferme') ? null : t.getBoundingClientRect(), large = innerWidth > 860, ouvert = !$('#haut').hidden; document.documentElement.style.setProperty('--libre', large && r ? r.width + 12 + 'px' : '0px'); this.A.sc.cadre(large && r ? r.width / 2 : 0, large ? ouvert ? 18 : 0 : r ? (r.height + 40) / 2 : ouvert ? 10 : 0); }

  /* ---------- bandeau ---------- */
  haut() {
    const e = this.e, P = this.A.D.plans; $('#partie').textContent = e.id ? `${P[Math.min(3, Math.floor((Math.min(e.dec, 1805) - 1415) / 100))].nom}, ${e.dec >= 1815 ? 1815 : e.dec + '-' + (e.dec + 9)}` : 'Aucune partie'; $('#partie').title = e.nom || '';
    const L = $('#piste'); if (!L.children.length) for (let i = 1; i <= 8; i++) L.append(h('li', h('button', {onclick: () => this.pan.montreEtape(i)}, ETAPES[i].n))); [...L.children].forEach((li, j) => { const i = j + 1; li.className = e.id && i < e.etape ? 'fait' : e.id && i === e.etape ? 'ici' : ''; if (i === e.etape) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    $('#mene').textContent = this.situation(); const b = $('#b-etape'), a = this.principale(); b.hidden = !a; if (a) { b.textContent = a[0]; b.onclick = a[1]; b.disabled = !!a[2]; }
  }
  /** Une phrase : où en est la table. */
  situation() {
    const e = this.e, assis = this.assis(); if (this.A.lien.etatHote !== 'pret') return this.A.lien.genre === 'serveur' ? 'Serveur injoignable' : 'Le maître du jeu est absent'; if (!e.id) return '';
    switch (e.etape) {
      case 0: return e.tour.ordre.length ? `${this.nomDyn(e.tour.ordre[0])} commenceront` : `Mise en place, ${pluriel(assis.length, 'dynastie')} à table`; case 1: { const q = assis.filter(d => !SANS_JET.has(d)); return `${pluriel(q.filter(d => e.succ[d]).length, 'jet')} sur ${q.length}`; } case 2: { const n = this.A.restent; return n ? pluriel(n, 'carte') + ' à distribuer' : 'Toutes les cartes sont distribuées'; }
      case 3: return `${pluriel(assis.filter(d => e.percu?.[d]).length, 'revenu')} sur ${assis.length}`; case 4: { const d = e.tour.ordre[e.tour.i]; return d ? `${this.pseudo(d)}, action ${e.tour.act} sur 2` : 'Personne à table'; } case 5: return `Année ${e.an} sur 10${e.bat && !e.bat.fin ? ', bataille en cours' : ''}`; case 9: return 'La partie est finie'; default: return '';
    }
  }
  pseudo(d) { const j = Object.values(this.e.joueurs).find(x => x.d === d); return j ? j.p : this.nomDyn(d); }
  /** Le bouton principal : ce que cette personne a de plus utile à faire maintenant. */
  principale() {
    const e = this.e, A = this.A, d = this.dyn; if (!A.moi) return ['Se connecter', () => A.connexion()]; if (!A.lien.dedans) return ['Entrer dans la partie', () => A.entrer(A.lien.pid)]; if (this.mj) {
      if (e.etape === 2 && A.restent) return ['Distribuer les cartes', () => A.commande({o: 'mj', f: 'distribue'})]; const s = () => A.commande({o: 'mj', f: 'suivant'}); if (e.etape === 0) return ['Commencer', () => this.fen.commence()]; if (e.etape === 9) return ['Quitter la partie', () => A.quitte()];
      if (e.etape === 4) return [e.tour.act < 2 ? 'Action suivante' : e.tour.i < e.tour.ordre.length - 1 ? 'Joueur suivant' : 'Aux campagnes', s]; if (e.etape === 5) return [e.an < 10 ? 'Année suivante' : 'À l’entretien', s]; if (e.etape === 8) return ['Décennie suivante', s]; return ['Étape suivante', s];
    }
    if (!d) return e.etape === 0 ? ['Choisir ma dynastie', () => this.fen.dynasties()] : null; if ((e.etape === 0 || e.seance) && (!e.tirage[d] || e.tirage[d].re) && !(e.etape === 0 && e.tour.ordre.length)) return ['Lancer pour l’ordre', () => A.commande({o: 'ordre'})];
    if (e.etape === 1 && !e.succ[d] && !SANS_JET.has(d)) return ['Jet de succession', () => A.commande({o: 'succ'})]; if (e.etape === 3 && !e.percu?.[d]) return ['Percevoir mon or', () => this.pan.percoit()]; if (e.etape === 7 && !e.renf?.[d]) return ['Mes renforts', () => this.pan.montre('etape')]; if (e.etape === 4 && e.tour.ordre[e.tour.i] === d) return [e.tour.act < 2 ? '1re action jouée' : 'Finir mon tour', () => A.commande({o: 'fini'})]; return null;
  }
  /* ---------- joueurs ---------- */
  joueurs() {
    const e = this.e, la = this.A.lien.presents(), S = this.suivi(), L = Object.entries(e.joueurs).filter(x => x[0] !== CLE_MJ).sort((a, b) => a[1].s - b[1].s), dm = e.joueurs[CLE_MJ]?.d, act = e.etape === 4 ? e.tour.ordre[e.tour.i] : null, u = h('ul'), point = i => h('span.pj', {style: `background:${laque(i + 1)}`, 'aria-hidden': 'true'});
    const li = (sceau, nom, sous, on, tour, i) => h('li' + (tour ? '.tour' : ''), {title: on ? 'À la table' : 'Absent'}, sceau, h('span', h('span.nj', i != null && point(i), nom), h('small', sous)), h('span.la' + (on ? '' : '.non'), {role: 'img', 'aria-label': on ? 'à la table' : 'absent'})), val = d => { const r = this.ligne(d); return `${this.nomDyn(d)}${r >= 0 ? ', ' + S[r].p + ' de puissance' : ''}`; };
    u.append(li(dm ? this.pd(dm) : h('span.pd', {style: 'background:#2a1c12;color:#f0d79a', 'aria-hidden': 'true'}, 'MJ'), 'Mxgistral', 'maître du jeu' + (dm ? ', ' + val(dm) : ''), la.has(CLE_MJ), dm && dm === act, e.joueurs[CLE_MJ]?.s)); for (const [c, j] of L) u.append(li(this.pd(j.d), j.p, j.d ? val(j.d) : 'sans dynastie', la.has(c), j.d && j.d === act, j.s));
    const b = $('#joueurs'), t = b.querySelector('h2') || h('h2', h('button.lien', {onclick: () => b.classList.toggle('ouvert')}, '')); t.querySelector('button').textContent = `${L.length + 1} autour de la table`; b.replaceChildren(t, u);
  }

  /* ---------- noms, bulles et fiches ---------- */
  nomPiece(o) {
    const n = SORTES[o.k].n, D = this.nomDyn.bind(this); switch (o.k) { case 'pos': return `Possession des ${D(o.d)}`; case 'ter': return o.e; case 'dec': return 'Cité découverte'; case 'jou': return `Pion de ${o.p}`; case 'arm': return `Armée ${o.i === 2 ? 'II' : 'I'} des ${D(o.d)}`; case 'flo': return `Flotte ${o.i === 2 ? 'II' : 'I'} des ${D(o.d)}`; case 'gris': return o.e === REVOLTE ? 'Révolte' : o.e ? `Troupe de ${o.e}` : 'Pion gris'; case 'feuille': return FEUILLES[o.m]?.t || n; case 'carte': { const c = this.A.cartes[o.c]; return !c ? 'Paquet de la décennie' : lisible(this.e, this.cle, o) ? c.t : `Carte de ${c.dec}, ${c.dos}`; } default: return n; }
  }
  citeA(x, z, d = 11) { return this.A.mains.citeSous(x, z, d)?.c || null; }
  infos(o, x, y, p) {
    const b = $('#bulle'); if (this.fixe) return; const e = this.e; if (!e || !o && !p || !$('#menu').hidden) { b.hidden = true; return; } const L = [], T2 = T.caseSuivi(...(p || (o && !o.pile ? [o.x, o.z] : [1e5, 1e5]))); if (o) {
      const q = o.id === '@paquet' ? null : o; L.push(h('b', q ? this.nomPiece(o) : 'Cartes de la décennie')); const s = this.dyn; if (!q) L.push(h('div', pluriel(this.A.restent, 'carte') + ' à distribuer' + (this.mj ? ' : clique pour poser la suivante' : '')));
      else if (o.pile) { if (['pos', 'ter'].includes(o.k) || VAL[o.k]) L.push(h('div', 'La pile ne diminue pas')); } else if (o.k === 'arm' || o.k === 'flo') { const r = this.ligne(o.d), n = r >= 0 ? this.suivi()[r][(o.k === 'arm' ? 'a' : 'f') + (o.i || 1)] : null; if (n != null) L.push(h('div', o.k === 'arm' ? pluriel(n, 'soldat') : pluriel(n, 'navire'))); const a = o.k === 'flo' && Object.values(e.objets).find(z => z.s === o.id); if (a) L.push(h('div', 'Transporte : ' + this.nomPiece(a))); if (e.mob?.[`${o.d}:${o.k === 'arm' ? 'a' : 'f'}${o.i}`]) L.push(h('div', 'Mobilisée cette décennie')); } else if (o.k === 'gris') L.push(h('div', o.n ? pluriel(o.n, 'soldat') : 'Effectif à noter')); else if (o.k === 'jou') L.push(h('div', e.joueurs[o.cl]?.d ? `Dirige les ${this.nomDyn(e.joueurs[o.cl].d)}` : 'À poser à gauche d’une dynastie, sur le plateau de suivi')); else if (o.k === 'dec' && !o.pile) L.push(h('div', 'Ouverte à la colonisation'));
      else if (o.k === 'ter' && e.dom[o.e]) L.push(h('div', `État des ${this.nomDyn(e.dom[o.e])}`)); else if (o.k === 'ter') L.push(h('div', 'État non-joueur')); else if (VAL[o.k] && T2) L.push(h('div', `${NOMS_CASE[T2.k] || ''} ${NOMS_CASE[T2.k] ? this.suivi()[T2.r][T2.k] : ''}`)); else if (o.k === 'feuille') L.push(h('div', o.vu ? `Validée en ${o.vu}` : o.sg?.length ? 'Signée par ' + o.sg.map(s => s[1]).join(', ') : 'Clique pour écrire')); else if (o.k === 'carte') L.push(h('div', lisible(e, this.cle, o) ? (o.f ? 'Clique pour lire' : 'À toi seul : clique pour lire') : 'Face cachée')); else if (o.k === 'de') L.push(h('div', 'Clique pour lancer'));
      if (q && !o.pile && !T2) { const c = o.v ? this.A.D.cites.find(q2 => q2.id === o.v) : this.citeA(o.x, o.z, 6); if (c) L.push(h('div', this.phraseCite(c))); } const dr = q ? this.A.mains.droit(o) : true; if (dr !== true && this.A.moi && !(VAL[o.k] && T2) && !(o.k === 'pos' && T2?.k === 'dyn')) L.push(h('div.non', dr));
    } else if (p) { const c = this.citeA(p[0], p[1], 9); if (c) L.push(h('b', c.n), h('div', this.phraseCite(c, 1))); else if (T2 && T2.l) L.push(h('b', T.LIGUES[T2.i][1]), h('div', ['Elle s’ouvre avec la carte Les 95 thèses, en 1515', 'Clique pour voir ses membres', 'En guerre : clique pour voir ses membres', 'Dissoute'][e.ligue || 0])); else if (T2 && e.lignes[T2.r] && T2.k === 'dyn') L.push(h('b', this.nomDyn(e.lignes[T2.r])), h('div', 'Clique pour ouvrir sa fiche')); else if (T2 && e.lignes[T2.r] && NOMS_CASE[T2.k]) L.push(h('b', `${NOMS_CASE[T2.k]} des ${this.nomDyn(e.lignes[T2.r])}`), h('div', String(this.suivi()[T2.r][T2.k]))); }
    if (!L.length) { b.hidden = true; return; } b.replaceChildren(...L); b.hidden = false; this.place(b, x, y);
  }
  place(b, x, y) { const w = b.offsetWidth, k = b.offsetHeight; b.style.left = Math.max(8, Math.min(innerWidth - w - 8, x + 18)) + 'px'; b.style.top = (y + 22 + k > innerHeight - 8 ? Math.max(8, y - k - 14) : y + 22) + 'px'; }
  phraseCite(c, seul) { const v = this.registre()[c.id], q = `niveau ${v?.lv ?? c.lv}${c.port ? ', port' : ''}`; if (!v) return (seul ? '' : c.n + ', ') + q + (this.e.con?.[c.id] ? ', libre et découverte' : ', pas encore découverte'); const d = this.e.dom[v.e]; return (seul ? '' : c.n + ', ') + `${q}, ${v.e}${d ? ` (${this.nomDyn(d)})` : ''}${v.occ ? `, occupée par ${v.occ}` : ''}${v.rev ? ', en révolte' : ''}`; }
  ficheCite(c, x, y) {
    const v = this.registre()[c.id], d = v && this.e.dom[v.e], b = $('#bulle'), F = Object.values(this.e.objets).filter(o => ['fort', 'dev', 'dec', 'emp', 'el', 'se'].includes(o.k) && (p => p && p.id === c.id)(this.citeA(o.x, o.z, 5))); this.fixe = {c, x, y};
    b.replaceChildren(h('b', c.n), h('div', `${c.reg}, ${c.cont}`), h('div', `Niveau ${v?.lv ?? c.lv}${c.port ? ', cité portuaire' : ''}${c.ter ? ', ' + c.ter : ''}`), h('div', v ? `Possédée par ${v.e}${d ? `, État des ${this.nomDyn(d)}` : ', État non-joueur'}` : this.e.con?.[c.id] ? 'Sans propriétaire, découverte : on peut la coloniser' : 'Sans propriétaire, pas encore découverte'), v?.rev && h('div', 'En révolte : elle ne rapporte plus rien'), v?.occ && h('div', `Occupée par ${v.occ} : elle ne rapporte pas à son propriétaire`), F.length && h('div', [...new Set(F.map(o => ({fort: 'fortifiée', dev: 'développée', dec: '', emp: 'siège de l’empereur', el: 'cité élective', se: 'cité du Saint-Empire'})[o.k]).filter(Boolean))].join(', '))); b.hidden = false; this.place(b, x, y);
  }
  epingle() { if (this.fixe) { this.fixe = null; $('#bulle').hidden = true; } }
  menu(L, x, y, titre, note) {
    const m = $('#menu'); if (!L) { if (!m.hidden) { m.hidden = true; m.replaceChildren(); } return; } $('#bulle').hidden = true; m.replaceChildren(h('p', titre), ...(note ? [h('p.petit', {style: 'font-weight:400;max-width:230px'}, note)] : []), ...L.map(q => h('button', {role: 'menuitem', onclick: () => { this.menu(null); q.f(); }}, q.pd && this.pd(q.pd), q.n))); m.hidden = false; this.place(m, x - 10, y - 10); m.querySelector('button')?.focus({preventScroll: true});
  }
  /** Les messages passent au-dessus d'une fenêtre ouverte. */
  remonteAvis() { const b = $('#avis'); if (!b.showPopover) return; try { b.popover = 'manual'; if (b.matches(':popover-open')) b.hidePopover(); b.showPopover(); } catch { /* ils restent dessous */ } }
  avis(t, non) { if (!t) return; const b = $('#avis'); if (b.showPopover && !b.matches(':popover-open')) this.remonteAvis(); const v = [...b.children].find(x => x.textContent === t); if (v) v.remove(); const d = h('div' + (non ? '.non' : ''), t); b.append(d); while (b.children.length > 3) b.firstChild.remove(); setTimeout(() => d.remove(), 2600 + t.length * 45); }
  /* ---------- corbeille à l'écran ---------- */
  jeter(on) { const j = $('#jette'); j.hidden = !on; $('#bas').style.visibility = on ? 'hidden' : ''; if (!on) j.classList.remove('sur'); }
  jeterSur(on) { $('#jette').classList.toggle('sur', !!on); }
  surCorbeille(x, y) { const j = $('#jette'); if (j.hidden) return false; const r = j.getBoundingClientRect(); return x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= innerHeight; }
  /* ---------- actions ---------- */
  des(n) { this.vueDes(); this.A.commande({o: 'des', n}); }
  vueDes() { /* la caméra reste où elle est : le résultat s'affiche aussi dans le journal */ }
  noms(v = !this.nomsVus) { this.nomsVus = v; reglage.ecrit('noms', v); this.bNoms.setAttribute('aria-pressed', String(v)); this.nomsSales = 1; this.A.sc.reveille(); }
  async plein() { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { this.avis('Ton navigateur refuse le plein écran ici.', 1); } }
  son() { this.muet = !this.muet; reglage.ecrit('muet', this.muet); reglerSon(this.muet); this.bSon.textContent = this.muet ? 'Son coupé' : 'Son'; if (!this.muet) bruit('pose'); }
  /** Se place assez haut pour que tout le plateau demandé tienne dans la partie libre de l'écran. */
  vue(i) {
    const v = VUES[i]; if (!v) return; this.epingle(); const [, x, z, w, k, p] = v, c = this.A.sc.cam, th = Math.tan(c.fov * Math.PI / 360), t = $('#tiroir'), r = t.hidden || t.classList.contains('ferme') ? null : t.getBoundingClientRect(), large = innerWidth > 860, fx = large && r ? (innerWidth - r.width - 30) / innerWidth : .98, fy = (innerHeight - 70 - (large ? 60 : (r?.height || 0) + 60)) / innerHeight, s = Math.sin(p) * k * U / 2;
    this.A.sc.va({x: x * U, z: z * U, d: Math.min(LOIN, Math.max(w * U / (2 * th * c.aspect * fx) + s, k * U * Math.cos(p) / (2 * th * fy) + s) * 1.02), p, a: 0});
  }
  vueDyn(d) { const o = Object.values(this.e.objets).find(q => q.k === 'arm' && q.d === d); if (o) this.A.sc.va({x: o.x * U, z: o.z * U, d: 5.2, p: .5, a: 0}); }
  versCite(id) { const r = this.A.mains.reperes.find(q => q.c.id === id); if (r) this.A.sc.va({x: r.x * U, z: r.z * U, d: 3.4, p: .5}); }
  reveleSuivante() { const id = this.A.paquet()[0]; if (id) this.A.commande({o: 'mj', f: 'revele', id}); else this.avis('Toutes les cartes de la décennie sont distribuées.'); }
  ouvreFeuille(id) { this.fen.feuille(id); } lisCarte(o) { const q = typeof o === 'string' ? {c: o, f: 1} : o; if (!lisible(this.e, this.cle, q)) return this.mj ? this.fen.confirme('Lire cette carte ?', `Elle est à ${this.pseudo(q.d)}, qui n’est pas tenu de la montrer avant de la jouer. Si tu diriges aussi une dynastie, laisse-la face cachée.`, 'Lire en arbitre', () => this.fen.carte(q.c, q)) : this.avis(`Cette carte est à ${this.pseudo(q.d)} : face cachée jusqu’à son tour d’action.`); this.fen.carte(q.c, q); } editeCase(r, k) { this.fen.compte(r, k); } nommeGris(o) { this.fen.nommeGris(o); } domaine(n) { this.fen.domaine(n); }
  confie(o, x, y) { const L = Object.values(this.e.joueurs).filter(j => j.d).map(j => ({n: `${j.p}, ${this.nomDyn(j.d)}`, pd: j.d, f: () => this.A.commande({o: 'mj', f: 'confie', id: o.id, d: j.d})})); this.menu(L, x, y, 'Confier ce pion à', L.length ? null : 'Personne n’a encore de dynastie.'); }

  /* ---------- noms des cités et curseurs, redessinés avec l'image ---------- */
  image(dessinee) {
    if (this.nomsVus && (dessinee || this.nomsSales)) this.dessineNoms(); else if (!this.nomsVus && this.nomsSales) { this.cx.clearRect(0, 0, this.cv.width, this.cv.height); } this.nomsSales = 0;
  }
  dessineNoms() {
    const c = this.cx, cv = this.cv, q = Math.min(2, devicePixelRatio || 1), W = innerWidth, H = innerHeight; if (cv.width !== Math.round(W * q) || cv.height !== Math.round(H * q)) { cv.width = Math.round(W * q); cv.height = Math.round(H * q); } c.setTransform(q, 0, 0, q, 0, 0); c.clearRect(0, 0, W, H); const v = this.A.sc.vue; if (!this.e || !this.A.mains) return; const R = this.registre(), pris = [], pr = v.d < 7.5, L = [];
    for (const r of this.A.mains.reperes) { const s = this.A.sc.ecran(r.x, 4, r.z); if (!s.devant || s.x < -60 || s.x > W + 60 || s.y < 40 || s.y > H + 20) continue; L.push([r, s, (R[r.c.id]?.lv || r.c.lv)]); } L.sort((a, b) => b[2] - a[2]); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const [r, s] of L) { const reg = R[r.c.id], n = pr ? r.c.n + (reg ? ` (${reg.e})` : '') : reg?.e || r.c.n, f = pr ? 14 : 12.5; c.font = `700 ${f}px "Alegreya Sans",sans-serif`; const w = (this.larg ||= new Map()).get(f + n) ?? (() => { const l = c.measureText(n).width; this.larg.set(f + n, l); return l; })(), dy = pr ? Math.min(34, 78 / v.d) + 9 : 13, x0 = s.x - w / 2 - 5, y0 = s.y + dy - 9; if (pris.some(b => x0 < b[2] && x0 + w + 10 > b[0] && y0 < b[3] && y0 + 18 > b[1])) continue; pris.push([x0, y0, x0 + w + 10, y0 + 18]); const d = reg && this.A.P.dyn[this.e.dom[reg.e]]; c.fillStyle = d ? d.col : '#fbf5e3'; c.globalAlpha = .93; c.beginPath(); c.roundRect(x0, y0, w + 10, 18, 5); c.fill(); c.globalAlpha = 1; c.strokeStyle = 'rgba(30,16,8,.75)'; c.lineWidth = 1; c.stroke(); c.fillStyle = d ? d.enc : '#2a1c12'; c.fillText(n, s.x, s.y + dy + .5); }
  }
}
