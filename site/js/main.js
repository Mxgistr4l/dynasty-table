/* Ouverture de la salle, connexion des joueurs, boucle d'image. */
import {Scene} from './scene.js';
import {Decor} from './decor.js';
import {Pieces} from './pieces.js';
import {Plateaux} from './plateaux.js';
import {installePapiers, chargeLogo} from './papiers.js';
import {NSIEGES} from './disposition.js';
import {CLE_MJ, ETAPES, SORTES, cleDe} from './moteur.js';
import {graine, pseudoValide} from './identite.js';
import {ouvreLien} from './reseau.js';
import {Mains} from './mains.js';
import {Ui} from './ui.js';
import {bruit} from './sons.js';
import {$, h, jour, pluriel, reglage} from './outils.js';

const A = {moi: null, lien: null, restent: 0}, POLICES = ['700 20px Cinzel', '600 20px Cinzel', '400 20px "Alegreya Sans"', '500 20px "Alegreya Sans"', '700 20px "Alegreya Sans"', 'italic 400 20px "Alegreya Sans"', '400 20px "Petit Formal Script"'];
const dit = t => { $('#etatcharge').textContent = t; }, jauge = v => { $('.jauge i').style.width = Math.round(Math.max(2, Math.min(100, v * 100))) + '%'; };
const lis = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' : ' + r.status); return r.json(); };

/* ---------- commandes et paquet ---------- */
A.commande = async c => { const r = await A.lien.commande(c); if (r) A.ui.avis(r, 1); return r; };
A.paquet = () => { const e = A.lien?.e; return e?.id && e.etape < 9 ? (A.parDec[e.dec] || []).filter(i => !e.cartes.tirees.includes(i)) : []; };

/* ---------- la table suit l'état reçu ---------- */
const propre = id => !/^[@~§]/.test(id);
function toutMontre(e, avant) {
  const P = A.P, meme = avant && avant.id === e.id && avant.objets; if (A.mains?.tenu) A.mains.lache(null);
  for (const id of [...P.vues.keys()]) if (propre(id) && (!meme || !e.objets[id])) P.cache(id); for (const o of Object.values(e.objets)) P.montre(o, {anime: !!meme}); A.B.majSuivi(e); decade(); sieges(); A.ui.change(); A.ui.fen.change();
}
function decade() { const e = A.lien.e, L = A.paquet(); A.restent = L.length; A.B.reste(A.restent, Math.min(e.dec, 1805), A.cartes[L[0]]?.d || ''); A.decor.applique(Math.max(0, Math.min(3, Math.floor((Math.min(e.dec, 1805) - 1415) / 100)))); }
function sieges() { const e = A.lien.e, c = {}; for (const j of Object.values(e.joueurs)) if (j.d) c[j.s] = A.P.dyn[j.d]?.col; const s = JSON.stringify(c); if (s === sieges.s) return; sieges.s = s; for (let i = 0; i < NSIEGES; i++) A.decor.siege(i, c[i]); A.sc.reveille(); }
/** Débarrasse la table : on revient au menu. */
function debarrasse() { if (A.mains?.tenu) A.mains.lache(null); for (const id of [...A.P.vues.keys()]) if (propre(id)) A.P.cache(id); A.B.reste(0, 1415); A.restent = 0; for (const [pair, a] of autres) { finit(pair, a); a.el.remove(); autres.delete(pair); } }
function partiel({o, m, j}) {
  const P = A.P, M = A.mains, e = A.lien.e; let bouge = 0;
  for (const [id, x] of Object.entries(o || {})) {
    if (!x) { if (M.tenu?.ids.includes(id)) M.lache(null); P.cache(id); continue; } if (M.tenu?.ids.includes(id)) continue;
    const f = x.u && M.fantomes.get(x.u); if (f) { P.cache(f); M.fantomes.delete(x.u); P.montre(x, {anime: false}); continue; } if (P.vues.has(id)) bouge++; else if (x.k !== 'c1' && x.k !== 'c5' && x.k !== 'c10') bouge++; P.montre(x);
  }
  if (bouge && !M.tenu) setTimeout(() => bruit('pose', .5), 240); if (m) { if ('dec' in m || 'cartes' in m || 'id' in m || 'etape' in m) decade(); if ('joueurs' in m || 'lignes' in m) sieges(); if ('lignes' in m || 'ligue' in m) A.B.majSuivi(e); if ('tour' in m || 'etape' in m) aMoi(); }
  for (const l of (j || []).slice(-3)) if (l.g === 'c') { if (l.q !== A.moi?.p) A.ui.avis(`${l.q} : ${l.m}`); } else A.ui.avis(l.m); if (e) A.ui.change(); A.ui.fen.change();
}
function aMoi() { const e = A.lien.e, d = A.ui.dyn, k = e.etape === 4 && d && e.tour.ordre[e.tour.i] === d ? e.dec + ':' + d : ''; if (k && k !== aMoi.k) { A.ui.avis('À toi de jouer : deux actions.'); bruit('cloche'); A.ui.pan.montre('etape'); } aMoi.k = k; }

/* ---------- les gestes des autres ---------- */
const autres = new Map();
function gestes() {
  const L = A.lien, e = L.e; if (!e) return; const ici = p => L.qui.get(p) && L.ou.get(p) === L.pid; for (const [pair, a] of autres) if (!L.pairs.has(pair) || !ici(pair)) { finit(pair, a); a.el.remove(); autres.delete(pair); }
  for (const [pair, p] of L.pairs) { const cle = L.qui.get(pair); if (!ici(pair)) continue; let a = autres.get(pair); if (!a) { a = {el: h('div.cur'), x: 0, z: 0}; $('#reperes').append(a.el); autres.set(pair, a); } const j = e.joueurs[cle], d = A.P.dyn[j?.d], n = cle === CLE_MJ ? 'Mxgistral' : j?.p || cle; if (a.n !== n + j?.d) { a.n = n + j?.d; a.el.textContent = n; a.el.style.cssText = `background:${d?.col || '#2a1c12'};color:${d?.enc || '#f0d79a'}`; }
    if (Array.isArray(p.c) && p.c.every(Number.isFinite)) { if (a.cx == null) { a.x = p.c[0]; a.z = p.c[1]; } a.cx = p.c[0]; a.cz = p.c[1]; a.vu = performance.now(); } const t = Array.isArray(p.t) && SORTES[p.t[1]] ? p.t : null; if (a.t && (!t || t[0] !== a.t[0] || t[1] !== a.t[1] || t[2] !== a.t[2])) finit(pair, a); a.t = t; if (t) A.sc.reveille(300); }
}
function finit(pair, a) { if (!a.t) return; const id = a.t[0], P = A.P; if (id) { const o = A.lien.e?.objets[id]; if (o && P.vues.has(id) && !A.mains.tenu?.ids.includes(id)) setTimeout(() => { const q = A.lien.e?.objets[id]; if (q && ![...autres.values()].some(b => b.t?.[0] === id)) P.montre(q); }, 220); } else P.cache('§' + pair); a.t = null; a.p = null; }
function bougeAutres(t, dt) {
  const P = A.P, k = 1 - Math.exp(-dt * 12); for (const [pair, a] of autres) {
    if (a.cx != null) { a.x += (a.cx - a.x) * k; a.z += (a.cz - a.z) * k; const s = A.sc.ecran(a.x, 4, a.z), on = s.devant && t - a.vu < 25000; a.el.style.display = on ? '' : 'none'; if (on) a.el.style.transform = `translate(${s.x + 9}px,${s.y + 9}px)`; if (Math.abs(a.cx - a.x) + Math.abs(a.cz - a.z) > .5) A.sc.reveille(80); }
    if (!a.t) continue; const [id, kd, n, x, z, y, ang, i] = a.t; if (![x, z, y].every(Number.isFinite) || id && !P.vues.has(id) || A.mains.tenu?.ids.includes(id)) continue; const p = a.p ||= {x, z, y}; p.x += (x - p.x) * k; p.z += (z - p.z) * k; p.y += (y - p.y) * k;
    if (id) { const v = P.vues.get(id); P.mouv.delete(id); v.aff = {...v.o, x: p.x, z: p.z, y: p.y, a: ang || 0}; P.place(id, P.matrice(v.aff)); } else { const o = {id: '§' + pair, k: kd, x: p.x, z: p.z, y: p.y, a: ang || 0, f: 1}; if (['pos', 'arm', 'flo'].includes(kd)) { if (!P.dyn[n]) continue; o.d = n; } else if (kd === 'ter' || kd === 'gris') o.e = String(n || '').slice(0, 40); else if (kd === 'feuille') o.m = n; if (kd === 'jou') continue; if (i) o.i = i; if (kd !== 'carte' && kd !== 'de') P.montre(o, {anime: false}); } A.sc.reveille(80);
  }
}

/* ---------- entrée : pseudo et mot de passe ---------- */
let essai = null, attendMJ = null;                 // la connexion en cours ; celle qui attend l'arrivée du maître du jeu
const tente = c => { essai = c; attendMJ = null; return A.lien.connecter(c.p, c.g, !!c.neuf, c.code); };
async function formulaire(message, non, plus = {}) {
  A.auMenu = 0; $('.plaque').classList.remove('large');
  const L = A.lien, mjFait = await L.compteMJ().catch(() => true), premiere = !mjFait && (L.genre === 'local' || L.genre === 'artefact' && L.proprio || L.genre === 'serveur'), z = $('#entree'); let neuf = plus.neuf ?? premiere;
  const pseudo = h('input', {type: 'text', name: 'username', autocomplete: 'username', maxLength: 24, required: true, value: plus.pseudo ?? (premiere && (L.genre !== 'serveur' || L.surPlace) ? 'Mxgistral' : ''), autocapitalize: 'off', spellcheck: false}), mdp = h('input', {type: 'password', name: 'password', required: true, minLength: 1, maxLength: 128}), mdp2 = h('input', {type: 'password', autocomplete: 'new-password', maxLength: 128}), code = h('input', {type: 'text', autocomplete: 'off', maxLength: 40}), garde = h('input', {type: 'checkbox', checked: true}), info = h('p.encart', {role: 'alert', hidden: !message, className: 'encart' + (non ? ' non' : '')}, message || ''), b = h('button.btn.pri', {type: 'submit'}, '');
  const c2 = h('label.champ', h('span', 'Confirmer le mot de passe'), mdp2), cc = h('label.champ', h('span', 'Code affiché dans la fenêtre du serveur'), code), on = [h('button', {onclick: () => { neuf = false; maj(); }}, 'Se connecter'), h('button', {onclick: () => { neuf = true; maj(); }}, 'Créer un compte')], perdu = h('button.lien', {onclick: async () => { await L.effaceMJ(); formulaire('Choisis un nouveau mot de passe pour Mxgistral.', 0, {neuf: true, pseudo: 'Mxgistral'}); }}, 'Mot de passe de Mxgistral oublié');
  const maj = () => { on.forEach((x, i) => x.setAttribute('aria-pressed', String(!!i === neuf))); c2.hidden = !neuf; mdp2.required = neuf; mdp.autocomplete = neuf ? 'new-password' : 'current-password'; cc.hidden = !(neuf && L.genre === 'serveur' && !L.surPlace && cleDe(pseudo.value) === CLE_MJ); b.textContent = neuf ? 'Créer mon compte et entrer' : 'Entrer'; perdu.hidden = !(L.effaceMJ && mjFait && (L.genre === 'local' || L.proprio) && !neuf); }; pseudo.addEventListener('input', maj);
  const dire = (t, n) => { info.textContent = t; info.hidden = !t; info.className = 'encart' + (n ? ' non' : ''); b.disabled = false; };
  const lieu = L.genre === 'local' ? 'Table d’essai : les parties restent dans ce navigateur, personne d’autre ne les voit.' : L.etatHote !== 'pret' && !(L.genre === 'artefact' && L.editeur) ? 'Le maître du jeu n’est pas là. Tu entreras dès qu’il arrive ; en attendant, tu peux regarder les parties.' : '';
  z.replaceChildren(premiere && h('p.encart', L.genre === 'serveur' && !L.surPlace ? 'Le maître du jeu n’a pas encore créé son compte.' : 'Première ouverture : crée le compte Mxgistral, celui du maître du jeu.'), lieu && h('p.encart', {id: 'lieu'}, lieu), info, h('div.deux', on), h('form', {onsubmit: async ev => {
    ev.preventDefault(); const p = pseudoValide(pseudo.value); if (!p) return dire('Pseudo de 2 à 24 caractères : lettres, chiffres, espaces, tirets.', 1); if (neuf && mdp.value.length < 6) return dire('Choisis un mot de passe d’au moins 6 caractères.', 1); if (neuf && mdp.value !== mdp2.value) return dire('Les deux mots de passe sont différents.', 1);
    dire('Vérification…'); b.disabled = true; const g = await graine(p, mdp.value); tente({p, g, neuf, code: code.value.trim(), garde: garde.checked}); }}, h('label.champ', h('span', 'Pseudo'), pseudo), h('label.champ', h('span', 'Mot de passe'), mdp), c2, cc, h('label.case', garde, 'Rester connecté sur cet appareil'), b), h('p.petit', {style: 'margin:12px 0 0;display:flex;gap:14px;flex-wrap:wrap'}, L.parties.length > 0 && h('button.lien', {onclick: () => menu()}, 'Regarder une partie sans compte'), perdu), h('p.petit', {style: 'margin:8px 0 0'}, 'Ton mot de passe ne quitte pas cet appareil ; seule une clé qui en est tirée sert à te reconnaître. Prends-en un que tu n’utilises pas ailleurs.')); for (const x of [...z.childNodes]) if (x.nodeType === 3) x.remove(); maj(); z.hidden = false; $('#charge').hidden = true; if (!$('#accueil').hidden && matchMedia('(pointer:fine)').matches) (pseudo.value ? mdp : pseudo).focus();
}
function connecte(moi) {
  const c = essai, deja = A.moi?.cle === moi.cle; essai = attendMJ = null; A.moi = moi; if (deja) { A.ui.change(); return; }                     // l'arbitre a changé : je suis déjà là
  if (c) reglage.ecrit('compte', c.garde ? {p: c.p, g: c.g} : null); const g = A.garde?.pid; if (g && A.lien.parties.some(p => p.id === g)) { A.garde.pid = null; return A.entrer(g); } if (A.lien.pid) return A.entrer(A.lien.pid); menu();
}
/** Le menu : toutes les parties en cours ; le maître du jeu peut en ouvrir et en supprimer. */
function menu(message, non) {
  const L = A.lien, moi = A.moi, mj = moi?.cle === CLE_MJ, z = $('#entree'), P = A.D.plans, der = reglage.lit('partie'), ouvert = L.etatHote === 'pret'; A.auMenu = 1; $('.plaque').classList.add('large'); if (!$('#accueil').hidden || !L.pid) A.ui.ferme();
  const carte = p => {
    const mien = moi && p.j.find(j => j[0] === moi.cle), la = L.presents(p.id), J = p.j.filter(j => j[2]).concat(p.j.filter(j => !j[2] && j[0] !== CLE_MJ)), age = P[Math.min(3, Math.floor((Math.min(p.dec, 1805) - 1415) / 100))].nom;
    return h('li.partie', h('div.pt', h('h3', p.nom), h('p', `Âge des ${age}, ${p.dec >= 1815 ? 1815 : 'décennie ' + p.dec}, ${ETAPES[p.etape]?.n.toLowerCase()}.` + (p.fin > p.age ? ` Fin en ${P[p.fin].age + 100}.` : '')), J.length ? h('div.pj2', J.map(([c, n, d]) => h('span' + (la.has(c) ? '.la2' : ''), {title: la.has(c) ? 'À la table' : 'Absent'}, A.ui.pd(d), n))) : h('p.petit', 'Personne n’y joue encore.'), h('p.petit', (mien?.[2] ? `Tu y diriges les ${A.P.dyn[mien[2]]?.n}. ` : mien ? 'Tu y as ta place. ' : '') + (p.t ? `Dernier geste : ${jour(p.t)}.` : ''))), h('div.pb', moi && h('button.btn.pri', {disabled: !ouvert, onclick: ev => { ev.target.disabled = true; A.entrer(p.id).then(() => { ev.target.disabled = false; }); }}, mien ? 'Reprendre' : 'Entrer'), h('button.btn.p', {onclick: () => A.regarde(p.id)}, 'Regarder'), mj && h('button.btn.p.rg', {onclick: () => A.ui.fen.confirme(`Supprimer « ${p.nom} » ?`, 'La partie disparaît du menu de tous les joueurs. Une copie reste dans les sauvegardes automatiques, d’où tu peux la reprendre.', 'Supprimer', async () => { const r = await A.commande({o: 'mj', f: 'supprimer', id: p.id}); if (!r) { copies.oublie(p.id); menu(); A.ui.avis('Partie supprimée.'); } })}, 'Supprimer')));
  };
  const L2 = L.parties.slice().sort((a, b) => (b.id === der) - (a.id === der) || b.t - a.t); z.replaceChildren(...[h('div.mt', moi ? h('span', 'Connecté sous le nom de ', h('b', moi.p)) : h('span', 'Sans compte, tu peux seulement regarder'), h('button.lien', {onclick: () => moi ? A.deconnecte() : formulaire()}, moi ? 'Se déconnecter' : 'Se connecter')), message && h('p.encart' + (non ? '.non' : ''), {role: 'alert'}, message), mj && ouvert && copies.bloc(L), !ouvert && h('p.encart', L.genre === 'serveur' ? 'La connexion au serveur est coupée ; elle reprend d’elle-même.' : 'Le maître du jeu n’est pas là : les parties attendent son retour.'), h('h2', L2.length ? 'Parties en cours' : 'Aucune partie en cours'), L2.length ? h('ul.parties', L2.map(carte)) : h('p', mj ? 'Choisis un des quatre âges : le plateau se met en place selon son plan.' : 'Le maître du jeu n’a pas encore ouvert de partie. Laisse cette page ouverte : elle apparaîtra ici.'), mj && h('div.ligne', h('button.btn' + (L2.length ? '' : '.pri'), {onclick: () => A.ui.fen.nouvelle()}, 'Nouvelle partie'), h('button.btn', {onclick: () => A.ui.fen.sauvegardes()}, 'Reprendre une sauvegarde'))].filter(Boolean)); z.hidden = false; $('#charge').hidden = true;
}
A.menu = menu;
/* Certains hébergeurs effacent le disque du serveur : le navigateur du maître du jeu garde une copie de ses dernières parties. */
const copies = {
  L: () => reglage.lit('copies', []), vu: '',
  note() { const e = A.lien?.e; if (A.lien?.genre !== 'serveur' || A.moi?.cle !== CLE_MJ || !e?.id || !A.lien.pid) return; const m = e.id + '|' + e.seq + '|' + A.lien.seq; if (m === this.vu) return; this.vu = m; const l = [{id: e.id, nom: e.nom, dec: e.dec, t: Date.now()}, ...this.L().filter(c => c.id !== e.id)]; for (const c of l.slice(4)) reglage.ecrit('copie:' + c.id, null); reglage.ecrit('copie:' + e.id, e); reglage.ecrit('copies', l.slice(0, 4)); },
  oublie(id) { reglage.ecrit('copie:' + id, null); reglage.ecrit('copies', this.L().filter(c => c.id !== id)); },
  bloc(L) { const l = L.genre === 'serveur' ? this.L().filter(c => !L.parties.some(p => p.id === c.id)) : []; return l.length ? h('div.encart', h('p', 'Le serveur n’a plus ces parties, mais ce navigateur en a gardé une copie.'), ...l.map(c => h('div.ligne', h('span', h('b', c.nom), `, décennie ${c.dec}, copie du ${jour(c.t)}`), h('button.btn.p.pri', {onclick: async () => { const e = reglage.lit('copie:' + c.id); if (!e) return A.ui.avis('Cette copie ne se lit plus.', 1); const r = await A.commande({o: 'mj', f: 'importer', e, neuf: c.id}); if (!r) A.ui.avis('La partie est de retour dans le menu.'); }}, 'Remettre en ligne'), h('button.btn.p', {onclick: () => { this.oublie(c.id); menu(); }}, 'Oublier')))) : null; },
};
setInterval(() => copies.note(), 15000); addEventListener('pagehide', () => copies.note()); A.connexion = () => { A.ui.ferme(); formulaire(); };
const ouvreTable = id => { A.auMenu = 0; reglage.ecrit('partie', id); A.ui.pan.on = 'etape'; A.ui.ouvre(); };
/** Prendre place dans une partie. */
A.entrer = async (id, neuf) => {
  if (!A.moi) { menu(); return 'non'; } const r = await A.lien.entrer(id); if (r) { A.ui.avis(r, 1); if (!A.lien.pid) menu(r, 1); return r; } ouvreTable(id); const e = A.lien.e, d = A.ui.dyn; if (neuf) A.ui.vue(0);
  A.ui.avis(d ? `Bon retour, ${A.moi.p}. Tu diriges les ${A.ui.nomDyn(d)}.` : A.moi.cle === CLE_MJ ? `${e.nom}, décennie ${e.dec}.` : e.etape === 0 ? 'Pose ton pion à gauche d’une dynastie, sur le plateau de suivi.' : 'La partie est lancée : demande au maître du jeu de poser ton pion à côté d’une dynastie libre.'); return null;
};
A.regarde = async id => { const r = await A.lien.voir(id); if (r) return menu(r, 1); ouvreTable(id); };
A.quitte = async () => { copies.note(); A.ui.fen.ferme(); await A.lien.sortir(); debarrasse(); A.ui.ferme(); A.moi ? menu() : formulaire(); };
A.deconnecte = async () => { A.ui.fen.ferme(); if (A.lien.pid) await A.lien.sortir(); A.lien.deconnecter(); debarrasse(); A.moi = null; A.auMenu = 0; essai = attendMJ = null; reglage.ecrit('compte', null); A.ui.ferme(); formulaire(); };

/* ---------- ouverture ---------- */
async function ouvre() {
  dit('Ouverture de la salle'); jauge(.03); const q = reglage.lit('qualite') || (matchMedia('(pointer:coarse)').matches || Math.min(innerWidth, innerHeight) < 600 ? 'basse' : (navigator.deviceMemory || 8) < 4 ? 'moyenne' : 'haute');
  const [D, C, R] = await Promise.all([lis('data/jeu.json'), lis('data/cartes.json'), lis('data/regles.json'), chargeLogo(), Promise.all(POLICES.map(f => document.fonts.load(f).catch(() => {})))]); jauge(.14); Object.assign(A, {D, R, cartes: Object.fromEntries(C.map(c => [c.id, c])), index: C.map(c => [c.id, c.dec, c.d, c.fi]), parDec: {}}); for (const c of C) (A.parDec[c.dec] ||= []).push(c.id);
  let sc; try { sc = A.sc = new Scene($('#vue'), q); } catch { $('.jauge').hidden = true; dit('Cet appareil ou ce navigateur n’affiche pas la 3D (WebGL). Essaie avec une version récente de Chrome, Edge, Firefox ou Safari.'); return; }
  const lien = ouvreLien(D, A.index, dit).catch(e => ({erreur: e})); sc.ambiance(); dit('On dresse la table'); const decor = A.decor = new Decor(sc); await decor.bati(); jauge(.4); dit('On sort les pièces'); const P = A.P = new Pieces(sc, D); await P.charge(); P.bruit = bruit; installePapiers(P, A.cartes, sc); jauge(.55); dit('On déplie les cartes');
  const B = A.B = new Plateaux(sc, D, P, decor.mat); await new Promise(ok => { B.bati(n => { jauge(.55 + Math.min(4, n) * .08); if (n >= 4) ok(); }); setTimeout(ok, 40000); }); A.ui = new Ui(A); A.mains = new Mains(A); if (A.garde) { sc.va(A.garde.vue, 1); A.ui.pan.on = A.garde.onglet || 'etape'; $('#tiroir').classList.toggle('ferme', !!A.garde.plie); } boucle(performance.now()); dit('On ouvre la porte'); jauge(.92); const L = await lien; if (L.erreur) { $('.jauge').hidden = true; dit('Les parties n’ont pas pu être lues : ' + (L.erreur.message || 'erreur inconnue') + '. Recharge la page.'); return; }
  A.lien = L; jauge(1); L.sur('etat', toutMontre).sur('maj', partiel).sur('connecte', connecte).sur('pairs', () => { gestes(); const s = JSON.stringify([...L.qui, ...L.ou].sort()); if (s !== A.presents) { A.presents = s; A.ui.change(); if (A.auMenu) menu(); } }).sur('geste', gestes).sur('parties', () => { if (A.auMenu) menu(); }).sur('disparue', () => { A.ui.fen.ferme(); debarrasse(); A.ui.ferme(); A.moi ? menu('Cette partie vient d’être supprimée.') : formulaire('Cette partie vient d’être supprimée.'); });
  L.sur('refus', (m, net) => { const p = essai?.p; attendMJ = net ? null : essai; essai = null; if (net) reglage.ecrit('compte', null); if (A.moi) { A.moi = null; A.ui.fen.ferme(); debarrasse(); A.ui.ferme(); } A.auMenu = 0; formulaire(m, 1, {pseudo: p}); });
  L.sur('hote', s => { A.ui.change(); if (A.auMenu) menu(); if (s === 'perdu' && A.moi && L.pid) A.ui.avis(L.genre === 'serveur' ? 'Connexion au serveur coupée : elle reprend d’elle-même.' : 'Le maître du jeu est parti : la partie attend son retour.', 1); if (s === 'pret') { if (A.moi) { if (L.pid) A.ui.avis('La partie reprend.'); } else if (!essai) { const c = attendMJ || compte(); if (c) tente(c); else $('#lieu')?.remove(); } } });
  L.sur('souci', (e, n) => { if (e && (n === 1 || n == null)) A.ui.avis('L’enregistrement a échoué ; nouvel essai dans un instant.', 1); }); L.sur('adresses', () => A.ui.change());
  const c = compte(); if (c && (L.etatHote === 'pret' || L.genre === 'artefact' && L.editeur && cleDe(c.p) === CLE_MJ)) { dit(`Connexion de ${c.p}`); tente(c); setTimeout(() => { if (!A.moi && $('#entree').hidden) formulaire(); }, 15000); } else formulaire(); if (A.garde?.vu && !c && L.parties.some(p => p.id === A.garde.vu)) A.regarde(A.garde.vu);
}
const compte = () => { const c = reglage.lit('compte'); return c?.p && /^[0-9a-f]{64}$/.test(c.g) ? {...c, garde: true} : null; };

/* ---------- boucle ---------- */
let avant = 0, mesures = [], calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
function boucle(t) {
  requestAnimationFrame(boucle); if (document.hidden) return; const dt = Math.min(.05, (t - avant) / 1000 || .016); avant = t; A.P.anime(t); if (!calme || A.sc.actif > t) A.decor.vit(t); if (A.lien) bougeAutres(t, dt); if (calme && A.sc.actif < t && !A.ui.nomsSales) return; const d = A.sc.image(t); A.ui.image(d); if (d && A.sc.actif > t) adapte(t);
}
/* Sur un appareil lent, la finesse baisse d'un cran plutôt que de laisser l'image traîner. */
function adapte(t) { if (adapte.t && t - adapte.t < 250) mesures.push(t - adapte.t); adapte.t = t; if (mesures.length < 50) return; const m = mesures.slice().sort((a, b) => a - b)[25]; mesures = []; const r = A.sc.r.getPixelRatio(); if (m > 44 && r > .75) { A.sc.r.setPixelRatio(Math.max(.75, r - .25)); A.sc.r.setSize(A.sc.canvas.clientWidth, A.sc.canvas.clientHeight, false); } }

/* Quand une nouvelle version de la page arrive, chacun retrouve sa vue et son panneau ; la partie, elle, est dans la base. */
const chaud = globalThis.claude?.hot; let parti = 0; chaud?.snapshot?.(() => A.ui ? {vue: {...A.sc.but}, onglet: A.ui.pan.on, plie: $('#tiroir').classList.contains('ferme'), pid: A.lien?.dedans || null, vu: A.lien?.pid || null} : {});
const lance = garde => { if (parti++) return; if (garde?.vue) A.garde = garde; ouvre().catch(e => { console.error(e); $('.jauge').hidden = true; dit('La table ne s’est pas ouverte : ' + (e?.message || 'erreur inconnue') + '. Recharge la page pour réessayer.'); }); };
if (chaud?.ready) { chaud.ready(lance); setTimeout(lance, 2500); } else lance(chaud?.data); globalThis.DYNASTY = A;
