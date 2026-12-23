/* L'arbitre : l'état complet d'une partie, les droits de chacun, la mise en place et le déroulement de la décennie.
   Ce fichier n'utilise ni page ni réseau. Il tourne dans le navigateur du maître du jeu (artefact, partie d'essai)
   ou dans le serveur (version hébergée) ; les écrans des joueurs ne font qu'appliquer ce qu'il décide. */
import * as T from './disposition.js';

export const CLE_MJ = 'mxgistral';
export const cleDe = p => String(p || '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
export const ETAPES = [
  {n: 'Mise en place', r: '5.4'}, {n: 'Succession', r: '7 et 8'}, {n: 'Événements', r: '9'}, {n: 'Revenus', r: '10'}, {n: "Tours d'action", r: '11'},
  {n: 'Campagnes', r: '12'}, {n: 'Entretien', r: '14.1'}, {n: 'Renforts', r: '14.2'}, {n: 'Calendrier', r: '14.3'}, {n: 'Fin de la partie', r: '3.1'}];
export const MODES = {classique: 'Victoire classique', cumul: 'Puissance cumulée', seuil: 'Seuil de puissance', ascension: 'Ascension'};
export const DY = {sefevides: 'd-mxhgmrhq', orange: 'd-mxhgrq3g', vasa: 'd-mxhgv6hj', austria: 'd-mxhpegil', pontifes: 'd-mxhpgvhy'};
export const SANS_JET = new Set(['ottomans', 'doges', DY.pontifes]);                       // 7.1
export const SANS_COURONNE = new Set(['ottomans', 'doges', DY.pontifes, DY.sefevides]);     // 8
export const JAMAIS_ALLIES = new Set(['Ming', 'Qing', 'Chine', 'Timourides', 'Moghols']);   // 11.2
export const REVOLTE = 'Révolte';

/* r : rayon au sol ; w, d : boîte ; h : hauteur ; app : porte ce qu'on pose dessus ; anneau : entoure la pile d'une cité sans la porter. */
export const SORTES = {
  pos: {n: 'Marqueur de possession', r: 6.3, h: 2.4, app: 1}, ter: {n: 'Marqueur territorial', r: 5.6, h: 2, app: 1},
  se: {n: 'Cité du Saint-Empire', r: 6.3, h: 1.4, app: 1}, el: {n: 'Cité élective', r: 6.3, h: 1.4, app: 1},
  dec: {n: 'Marqueur de découverte', r: 6.3, h: 1.4, app: 1}, emp: {n: 'Titre impérial', r: 6.4, h: 11.4, app: 0, haut: 2.1},
  dev: {n: 'Marqueur de développement', r: 8.3, h: 7.6, app: 0, anneau: 1}, fort: {n: 'Marqueur de fortification', r: 8.8, h: 5.4, app: 0, anneau: 1},
  arm: {n: "Pion d'armée", r: 5.8, h: 27.7, app: 0}, flo: {n: 'Pion de flotte', w: 30, d: 11.9, h: 31.9, app: 0}, gris: {n: "Pion gris d'un État non-joueur", r: 5.8, h: 27.7, app: 0},
  jou: {n: 'Pion de joueur', r: 8.6, h: 16, app: 0},
  c1: {n: 'Cube de bronze (1)', w: 7.2, d: 7.2, h: 7.2, app: 1}, c5: {n: 'Cube de fer (5)', w: 7.2, d: 7.2, h: 7.2, app: 1}, c10: {n: "Cube d'or (10)", w: 7.2, d: 7.2, h: 7.2, app: 1},
  de: {n: 'Dé', w: 15, d: 15, h: 15, app: 1}, carte: {n: 'Carte Événement', w: 70, d: 120, h: .5, app: 1}, feuille: {n: 'Feuille', w: 105, d: 148, h: .4, app: 1},
  cal: {n: 'Marqueur de calendrier', r: 6.5, h: 24, app: 0},
};
export const VAL = {c1: 1, c5: 5, c10: 10};
export const PONT = {x: 3.9, y: 8.2};                     // où une armée se tient sur un navire
const SANS_FIN = new Set(['pos', 'ter', 'se', 'el', 'dev', 'fort', 'dec', 'gris', 'c1', 'c5', 'c10', 'feuille', 'emp', 'arm', 'flo']);
const COMMUNS = new Set(['c1', 'c5', 'c10', 'de', 'feuille', 'dev', 'fort']), PILE = new Set(['pos', 'ter', 'dec', 'dev', 'fort', 'emp', 'se', 'el']);
const SANS_TRACE = new Set(['dit', 'des', 'ecrit', 'signe']);                                // ces gestes ne s'annulent pas
const RD = Math.PI / 180;
const r1 = v => Math.round(v * 10) / 10;
export const hasard = n => { const a = new Uint32Array(1); const lim = Math.floor(4294967296 / n) * n; do globalThis.crypto.getRandomValues(a); while (a[0] >= lim); return a[0] % n; };
const d6 = () => 1 + hasard(6), signe = v => (v < 0 ? '− ' : '+ ') + Math.abs(v), sing = (n, m, p = m + 's') => `${n} ${n > 1 ? p : m}`;
export const partRevenu = (r, q) => Math.max(2, Math.ceil(r / q));                           // 9.3 : au moins 2 or, arrondi au supérieur
export const plafond = r => Math.max(15, 3 * r);                                             // 10.1
export const bonusNombre = (a, b) => b <= 0 ? 0 : a >= 3 * b ? 3 : a >= 2 * b ? 2 : a >= 1.5 * b ? 1 : 0;   // 12.3
export const pertes = (n0, ecart) => ecart >= 5 ? n0 : Math.ceil(n0 / (ecart >= 3 ? 2 : 4));

/* ---------- géométrie : une pièce repose sur la plus haute qui se trouve sous elle ---------- */
const boite = o => { const s = SORTES[o.k]; return s.w ? [s.w / 2, s.d / 2] : null; };
function coins(o) { const [a, b] = boite(o), c = Math.cos((o.a || 0) * RD), s = Math.sin((o.a || 0) * RD); return [[a, b], [a, -b], [-a, -b], [-a, b]].map(([u, v]) => [o.x + u * c + v * s, o.z - u * s + v * c]); }
function distBoite(o, x, z) {      // distance d'un point au bord de la boîte de o (0 dedans)
  const [a, b] = boite(o), c = Math.cos((o.a || 0) * RD), s = Math.sin((o.a || 0) * RD), dx = x - o.x, dz = z - o.z;
  const u = dx * c - dz * s, v = dx * s + dz * c; return Math.hypot(Math.max(0, Math.abs(u) - a), Math.max(0, Math.abs(v) - b));
}
export function chevauche(p, q, tol = 1.6) {
  const a = SORTES[p.k], b = SORTES[q.k];
  if (a.r && b.r) return Math.hypot(p.x - q.x, p.z - q.z) < a.r + b.r - tol * 1.5;
  if (a.r) return distBoite(q, p.x, p.z) < a.r - tol;
  if (b.r) return distBoite(p, q.x, q.z) < b.r - tol;
  const A = coins(p), B = coins(q);
  for (const o of [p, q]) for (const ang of [0, 90]) {
    const t = ((o.a || 0) + ang) * RD, ux = Math.cos(t), uz = -Math.sin(t), f = L => { const v = L.map(c => c[0] * ux + c[1] * uz); return [Math.min(...v), Math.max(...v)]; };
    const [a0, a1] = f(A), [b0, b1] = f(B); if (a1 - tol * .5 <= b0 || b1 - tol * .5 <= a0) return false;
  }
  return true;
}
export const hautDe = o => o.y + (SORTES[o.k].haut ?? SORTES[o.k].h);
/** Hauteur où se pose la pièce o ; `sous` ne garde que les pièces à considérer. */
export function appui(objets, o, sous) {
  let y = T.sol(o.x, o.z); if (SORTES[o.k].anneau) return y;
  for (const id in objets) { const p = objets[id]; if (p === o || p.s || !SORTES[p.k].app && p.k !== 'emp') continue; if (sous && !sous(p)) continue; if (p.y + SORTES[p.k].h <= y) continue; if (chevauche(o, p)) y = Math.max(y, hautDe(p)); }
  return r1(y);
}

/** Où se range un pion à côté d'une cité : la première place libre, à droite et en dessous pour une armée, au-dessus pour une flotte. */
export function placePion(objets, k, lieu, sauf) {
  const r = lieu.c.r * T.K, mer = k === 'flo', P = mer ? [0, 1, 2, 3].map(n => [r + 8 + n * 8, -r - 9 - n * 12]).concat([0, 1, 2].map(n => [-r - 8 - n * 8, -r - 9 - n * 12])) : [[1, 0], [2, 0], [-1, 0], [-2, 0], [1, 1], [2, 1], [-1, 1], [-2, 1], [3, 0], [-3, 0]].map(([i, j]) => [Math.sign(i) * (r + 6 + (Math.abs(i) - 1) * 14), r + 2 + j * 12]);
  const L = Object.values(objets).filter(o => o.id !== sauf && !o.s && (mer ? o.k === 'flo' : o.k === 'arm' || o.k === 'gris')), [x, z] = P.find(([a, b]) => !L.some(o => Math.hypot(o.x - lieu.x - a, o.z - lieu.z - b) < (mer ? 12 : 10))) || P[0]; return [r1(lieu.x + x), r1(lieu.z + z)];
}
const PIONS = new Set(['arm', 'flo', 'gris']), PRES = 14;                    // un pion lâché à moins de 14 mm d'une cité s'y trouve

export class Moteur {
  /** D : contenu de data/jeu.json ; index : [[id de carte, décennie, dynastie ou '', dernière décennie ou 0], …] */
  constructor(D, index, etat) {
    this.D = D; this.cite = dico(D.cites.map(c => [c.id, c])); this.dyn = dico(D.dyns.map(d => [d.id, d]));
    this.parDec = {}; this.carte = dico([]); for (const [id, dec, d, fin] of index) { (this.parDec[dec] ||= []).push(id); this.carte[id] = {dec, d: d || '', fin: fin || 0}; }
    this.repere = D.cites.map(c => { const [x, z] = T.versTable(c.m, c.x, c.y); return {c, x, z}; }); this.lieu = dico(this.repere.map(p => [p.c.id, p]));
    this.e = etat || this.vide(); this.sale = new Set(); this.touches = new Set(); this.notes = []; this.histo = []; this.cliche = null; this.seq = this.e.seq || 0;
  }
  vide() {
    return {v: 2, id: '', nom: '', age: 0, fin: 0, mode: 'classique', seuil: 100, dec: 1415, etape: 0, an: 1, tour: {ordre: [], i: 0, act: 1}, tirage: {}, seance: 0, succ: {}, percu: {}, cumul: {},
      depart: {}, chantier: {}, renf: {}, mob: {}, vas: {}, suz: {}, dem: {}, con: {}, raid: null, ligue: 0, bat: null, auto: 1,
      joueurs: {}, lignes: Array(T.LIGNES).fill(null), dom: {}, droits: {communs: 1, tour: 1, dom: 1}, cartes: {tirees: [], fermees: []}, objets: {}, n: 1, journal: [], seq: 0};
  }
  /* ---------- écritures ---------- */
  meta(...k) { for (const x of k) this.sale.add(x); }
  maj(o) { this.touches.add(o.id); return o; }
  note(m, q = '', g = '') { const l = {t: Date.now(), m, q, g}; this.e.journal.push(l); if (this.e.journal.length > 120) this.e.journal.splice(0, this.e.journal.length - 120); this.notes.push(l); }
  nouveau(k, x, z, plus = {}) { const o = {id: (this.e.n++).toString(36), k, x: r1(x), z: r1(z), y: 0, a: 0, ...plus}; this.e.objets[o.id] = o; o.y = plus.y ?? appui(this.e.objets, o); this.meta('n'); return this.maj(o); }
  /** Tout ce qui a changé depuis le dernier appel, prêt à être diffusé. */
  releve() {
    if (!this.sale.size && !this.touches.size && !this.notes.length) return null;
    this.e.seq = ++this.seq; const d = {s: this.seq}; if (this.touches.size) { d.o = {}; for (const id of this.touches) d.o[id] = this.e.objets[id] || 0; }
    if (this.sale.size) { d.m = {}; for (const k of this.sale) d.m[k] = this.e[k]; } if (this.notes.length) d.j = this.notes;
    const copie = JSON.parse(JSON.stringify(d)); for (const id of this.touches) if (this.e.objets[id]?.u) { delete this.e.objets[id].u; this.cliche = null; }      // le repère d'une pose ne sert qu'à son auteur, une fois
    this.sale = new Set(); this.touches = new Set(); this.notes = []; return copie;
  }
  remplace(etat) { const s = Math.max(this.seq, etat.seq || 0) + 1; const v = this.vide(); this.e = {...v, ...etat, droits: {...v.droits, ...etat.droits}, seq: s}; this.seq = s; this.sale.clear(); this.touches.clear(); this.notes = []; this.histo = []; this.cliche = null; this.avp = null; this.migre(); this.synchro(); }
  objets(k) { return Object.values(this.e.objets).filter(o => o.k === k); }

  /* ---------- droits ---------- */
  estMJ(cle) { return cle === CLE_MJ; }
  dynDe(cle) { return this.e.joueurs[cle]?.d || null; }
  joueurDe(d) { return Object.keys(this.e.joueurs).find(c => this.e.joueurs[c].d === d) || null; }
  peut(cle, o) { return peutToucher(this.e, cle, o); }
  /** Les dynasties dirigées par un joueur, dans l'ordre du plateau de suivi. */
  assis() { return assis(this.e); }

  /* ---------- pose et retrait ---------- */
  /** Les pièces posées sur celles qu'on vient d'enlever redescendent. */
  retombe(avant) {
    const L = Object.values(this.e.objets).filter(p => !p.s && !SORTES[p.k].anneau && avant.some(q => p.id !== q.id && p.y >= q.y + .3 && chevauche(p, q))).sort((a, b) => a.y - b.y), vus = new Set(L.map(o => o.id));
    for (const p of L) { const y = appui(this.e.objets, p, q => q.y < p.y && !(vus.has(q.id) && q.y > p.y)); if (y !== p.y) { p.y = y; this.maj(p); } }
    if (L.length && avant.length < 40) this.retombeEncore(L);
  }
  retombeEncore(L) { for (const q of L) for (const p of Object.values(this.e.objets)) if (!p.s && !vusDans(L, p) && p.y > q.y && !SORTES[p.k].anneau && chevauche(p, q)) { const y = appui(this.e.objets, p, u => u.y < p.y); if (y !== p.y) { p.y = y; this.maj(p); } } }
  passagers(id) { return Object.values(this.e.objets).filter(p => p.s === id); }
  pose(id, x, z, a, v) {
    const o = this.e.objets[id]; if (!o) return; const avant = {...o}; x = r1(Math.max(T.TABLE.x0 + 6, Math.min(T.TABLE.x1 - 6, x))); z = r1(Math.max(T.TABLE.z0 + 6, Math.min(T.TABLE.z1 - 6, z)));
    o.x = x; o.z = z; if (a != null) o.a = ((Math.round(a) % 360) + 360) % 360; delete o.s;
    if (o.k === 'arm' || o.k === 'gris') for (const n of Object.values(this.e.objets)) if (n.k === 'flo' && !this.passagers(n.id).length) {
      const c = Math.cos(n.a * RD), s = Math.sin(n.a * RD), px = n.x + PONT.x * c, pz = n.z - PONT.x * s;
      if (Math.hypot(px - x, pz - z) < 9) { o.s = n.id; o.x = r1(px); o.z = r1(pz); o.y = r1(n.y + PONT.y); break; }
    }
    if (!o.s) o.y = appui(this.e.objets, o, p => p.s !== o.id && p.y < 9000);
    if (PIONS.has(o.k)) { const l = typeof v === 'string' && this.lieu[v]; if (o.s) o.v = this.e.objets[o.s].v; else if (l && Math.hypot(l.x - x, l.z - z) < 70) o.v = v; else { let b = null, m = PRES; for (const p of this.repere) { const q = Math.hypot(p.x - x, p.z - z); if (q < m) { m = q; b = p.c.id; } } o.v = b; } if (!o.v) delete o.v; }
    this.maj(o);
    if (o.k === 'flo') for (const p of this.passagers(o.id)) { if (o.v) p.v = o.v; else delete p.v; const c = Math.cos(o.a * RD), s = Math.sin(o.a * RD); p.x = r1(o.x + PONT.x * c); p.z = r1(o.z - PONT.x * s); p.y = r1(o.y + PONT.y); this.maj(p); }
    return avant;
  }
  retire(id) { const o = this.e.objets[id]; if (!o) return; for (const p of this.passagers(id)) { delete p.s; this.maj(p); } delete this.e.objets[id]; this.touches.add(id); return o; }
  place(o, x, z, y) { x = r1(x); z = r1(z); y = r1(y); if (o.x !== x || o.z !== z || o.y !== y) { o.x = x; o.z = z; o.y = y; this.maj(o); } return o; }

  /* ---------- plateau de suivi ---------- */
  ligneDyn(d) { return d ? this.e.lignes.indexOf(d) : -1; }
  dansCase(r, k, sorte) { return Object.values(this.e.objets).filter(o => (sorte ? o.k === sorte : VAL[o.k]) && (q => q && q.r === r && q.k === k)(T.caseSuivi(o.x, o.z))); }
  valeur(r, k) { return this.dansCase(r, k).reduce((s, o) => s + VAL[o.k], 0); }
  regle(r, k, v) {                 // remplace les cubes d'une case par le compte exact
    v = Math.max(0, Math.min(999, Math.round(v))); const c = T.colonne(k); for (const o of this.dansCase(r, k)) this.retire(o.id);
    const L = [...Array(Math.floor(v / 10)).fill('c10'), ...Array(Math.floor(v % 10 / 5)).fill('c5'), ...Array(v % 5).fill('c1')], nx = Math.floor((c.w + .4) / 7.6), nz = 3, z0 = T.ligneZ(r);
    L.forEach((s, i) => { const e = Math.floor(i / (nx * nz)), j = i % (nx * nz); this.nouveau(s, c.x + 4 + (j % nx) * 7.6, z0 + 3.9 + Math.floor(j / nx) * 7.6, {y: r1(T.SUIVI.sol + e * 7.2)}); });
  }
  ajoute(r, k, v) { this.regle(r, k, this.valeur(r, k) + v); }
  /** Ouvre une ligne pour une dynastie qui n'en a pas : naissance d'une dynastie, ou dynastie admise par la table. */
  ajouteLigne(d) { let r = this.ligneDyn(d); if (r >= 0) return r; r = this.e.lignes.indexOf(null); if (r < 0 || !this.dyn[d]) return -1; this.e.lignes[r] = d; const l = T.loge(r, 'dyn'); this.nouveau('pos', l.x, l.z, {d, l: 1}); this.meta('lignes'); return r; }

  /* ---------- comptes d'après la carte ---------- */
  /** Ce qui est posé sur chaque cité, de bas en haut. */
  piles() {
    const cel = new Map(), V = {}, rev = {}; for (const o of Object.values(this.e.objets)) { if (o.k === 'gris' && o.rc) rev[o.rc] = o; if (PILE.has(o.k)) { const c = Math.round(o.x / 40) + ',' + Math.round(o.z / 40); (cel.get(c) || cel.set(c, []).get(c)).push(o); } }
    for (const {c, x, z} of this.repere) {
      const P = V[c.id] = {ter: [], pos: [], dec: [], bas: [], dev: null, fort: null, emp: null, rev: rev[c.id] || null}, gx = Math.round(x / 40), gz = Math.round(z / 40);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of cel.get((gx + i) + ',' + (gz + j)) || []) if (Math.hypot(o.x - x, o.z - z) < 4.5) { if (o.k === 'ter' || o.k === 'pos' || o.k === 'dec') P[o.k].push(o); else if (o.k === 'se' || o.k === 'el') P.bas.push(o); else P[o.k] ||= o; }
      P.ter.sort((a, b) => a.y - b.y);
    }
    return V;
  }
  /** Pour chaque cité : l'État qui la possède (marqueur du dessous), celui qui l'occupe (marqueur du dessus), son niveau. */
  registre(V = this.piles()) {
    const T2 = {}; for (const {c} of this.repere) { const {ter, dev, fort, rev, bas} = V[c.id]; if (!ter.length) continue;
      T2[c.id] = {e: ter[0].e, occ: ter.length > 1 && ter[ter.length - 1].e !== ter[0].e ? ter[ter.length - 1].e : null, lv: c.lv + (dev && (dev.q ?? 0) < this.e.dec ? 1 : 0), port: c.port, fort: fort ? 1 : 0, rev: rev ? 1 : 0, se: bas.length ? 1 : 0}; }
    return T2;
  }
  /** Puissance, revenu, capacités et États de chaque dynastie (2.5 et 10.1). */
  bilan(R = this.registre()) {
    const e = this.e, B = {}, st = {};
    for (const v of Object.values(R)) { const s = st[v.e] ||= {p: 0, r: 0, nav: 0, n: 0}; s.p += v.lv; s.n++; if (v.port) s.nav += v.lv; const mien = e.dom[v.e], autre = v.occ && (e.dom[v.occ] || v.occ) !== (mien || v.e); if (!autre && !v.rev) s.r += v.lv; }
    for (const [n, s] of Object.entries(st)) { const d = e.dom[n]; if (!d) continue; const b = B[d] ||= {p: 0, nav: 0, n: 0, suz: null, r: 0, etats: []}; b.p += s.p; b.nav += s.nav; b.n += s.n; b.etats.push([n, s.p]); }
    for (const [d, b] of Object.entries(B)) { b.etats.sort((x, y) => y[1] - x[1] || (y[0] === e.suz[d]) - (x[0] === e.suz[d]) || x[0].localeCompare(y[0], 'fr')); b.suz = b.etats[0][0]; b.r = st[b.suz].r; }
    return B;
  }
  puissanceEtat(n, R = this.registre()) { let p = 0, nav = 0; for (const v of Object.values(R)) if (v.e === n) { p += v.lv; if (v.port) nav += v.lv; } return {p, nav}; }
  /** 11.3 : la dynastie de joueur dont la puissance atteint une fois et demie celle de la deuxième. */
  hegemonie(B = this.bilan()) { const L = this.assis().map(d => [d, B[d]?.p || 0]).sort((a, b) => b[1] - a[1]); return L.length > 1 && L[1][1] > 0 && L[0][1] >= 1.5 * L[1][1] ? L[0][0] : null; }

  /* ---------- la table se tient à jour d'elle-même ---------- */
  /** Après chaque geste : disques de possession et découvertes sur la carte, puis États, puissance, revenu, pions de joueur et ligues sur le plateau de suivi. */
  synchro() {
    const e = this.e; if (!e.id) return; const av = this.avp, V = this.piles(); let con = 0;
    for (const {c, x, z} of this.repere) {
      const P = V[c.id], a = av?.[c.id]; let change = 0;
      if (P.ter.length) {
        const d = e.dom[P.ter[0].e] || ''; if (!e.con[c.id]) { e.con[c.id] = 1; con = 1; } for (const o of P.dec.splice(0)) { this.retire(o.id); change = 1; }
        const garde = d && (P.pos.find(o => o.d === d) || P.pos[0]); for (const o of P.pos) if (o !== garde) { this.retire(o.id); change = 1; } P.pos = garde ? [garde] : [];
        if (d && !garde) { P.pos = [this.nouveau('pos', x, z, {d, y: 0})]; change = 1; } else if (garde && garde.d !== d) { garde.d = d; this.maj(garde); }
      } else {
        if (a?.e && P.pos.length) { for (const o of P.pos.splice(0)) this.retire(o.id); change = 1; }      // la cité vient de perdre son maître
        if (P.dec.length > 1) { for (const o of P.dec.splice(1)) this.retire(o.id); change = 1; }
        if (P.dec.length && !e.con[c.id]) { e.con[c.id] = 1; con = 1; } else if (!P.dec.length && e.con[c.id]) { if (av && a && !a.e) { delete e.con[c.id]; con = 1; } else { P.dec = [this.nouveau('dec', x, z, {y: 0})]; change = 1; } }
      }
      let y = T.EP; for (const o of [...P.bas, ...P.dec, ...P.pos, ...P.ter, ...(P.emp ? [P.emp] : [])]) { this.place(o, x, z, y); y = r1(y + SORTES[o.k].h); } if (change && av) this.retombe([{id: '', k: 'pos', x, z, y: -1}]);
    }
    if (con) this.meta('con'); const R = this.registre(V), B = this.bilan(R); this.avp = Object.fromEntries(this.repere.map(({c}) => [c.id, {e: R[c.id]?.e || null}]));
    const C = {}; for (const o of Object.values(e.objets)) if (o.k === 'ter' || VAL[o.k]) { const q = T.caseSuivi(o.x, o.z); if (q && q.r >= 0) (C[q.r + q.k] ||= []).push(o); } const L = (r, k) => C[r + k] || [], somme = (r, k) => L(r, k).reduce((s, o) => s + (VAL[o.k] || 0), 0);
    e.lignes.forEach((d, r) => {
      if (!d) return; const b = B[d], veut = b ? b.etats.map(q => q[0]) : [], ont = [...L(r, 'suz'), ...L(r, 'dep')].filter(o => o.k === 'ter'), pris = new Set();
      veut.forEach((n, i) => { const l = i ? T.loge(r, 'dep', (i - 1) % T.NDEP) : T.loge(r, 'suz'), y = T.SUIVI.sol + (i ? Math.floor((i - 1) / T.NDEP) * SORTES.ter.h : 0), o = ont.find(q => q.e === n && !pris.has(q.id)); if (o) { pris.add(o.id); this.place(o, l.x, l.z, y); } else this.nouveau('ter', l.x, l.z, {e: n, y: r1(y)}); });
      for (const o of ont) if (!pris.has(o.id)) this.retire(o.id);
      if (e.auto) for (const k of ['p', 'r']) { const v = b?.[k] || 0; if (somme(r, k) !== v) this.regle(r, k, v); }
    });
    this.pionsJoueurs(); this.rangeLigues();
  }
  pionsJoueurs() {
    const e = this.e, L = this.objets('jou'), pris = new Set(); for (const o of L) if (!e.joueurs[o.cl] || pris.has(o.cl)) this.retire(o.id); else pris.add(o.cl);
    const occ = new Set(), rang = o => { const n = Math.round((o.x - T.VESTIAIRE.x - 15) / T.VESTIAIRE.pas), [x, z] = T.placeVestiaire(Math.max(0, n)); return n >= 0 && n < T.VESTIAIRE.cols && Math.hypot(x - o.x, z - o.z) < .6 ? n : -1; }, attend = [];
    for (const [cl, j] of Object.entries(e.joueurs)) {
      let o = this.objets('jou').find(q => q.cl === cl); const r = this.ligneDyn(j.d); if (o && (o.p !== j.p || o.i !== j.s + 1)) { o.p = j.p; o.i = j.s + 1; this.maj(o); }
      if (r >= 0) { const l = T.loge(r, 'jou'); if (!o) this.nouveau('jou', l.x, l.z, {cl, p: j.p, i: j.s + 1, y: T.SUIVI.sol}); else this.place(o, l.x, l.z, T.SUIVI.sol); }
      else { const n = o ? rang(o) : -1; if (n >= 0 && !occ.has(n)) occ.add(n); else attend.push([cl, j, o]); }
    }
    for (const [cl, j, o] of attend) { let n = 0; while (occ.has(n)) n++; occ.add(n); const [x, z] = T.placeVestiaire(n), y = T.sol(x, z); if (o) this.place(o, x, z, y); else this.nouveau('jou', x, z, {cl, p: j.p, i: j.s + 1, y}); }
  }
  /** Les membres d'une ligue : {dyns: […], etats: […]}. */
  ligue(k) { return ligueDe(this.e, k); }
  rangeLigues() {
    T.LIGUES.forEach(([k], i) => { const vus = new Set(), L = Object.values(this.e.objets).filter(o => (o.k === 'pos' || o.k === 'ter') && T.caseSuivi(o.x, o.z)?.l === k).sort((a, b) => (a.k === 'ter') - (b.k === 'ter') || a.z - b.z || a.x - b.x); let n = 0;
      for (const o of L) { const c = o.k + (o.d || o.e); if (vus.has(c)) { this.retire(o.id); continue; } vus.add(c); const [x, z] = T.placeLigue(i, n++); this.place(o, x, z, T.SUIVI.sol); } });
  }
  entreLigue(k, sorte, n) { const autre = k === 'cat' ? 'pro' : 'cat'; for (const o of this.membres(autre)) if (o.k === sorte && (o.d || o.e) === n) this.retire(o.id); if (this.membres(k).some(o => o.k === sorte && (o.d || o.e) === n)) return; const i = T.LIGUES.findIndex(q => q[0] === k), [x, z] = T.placeLigue(i, T.NLIG - 1); this.nouveau(sorte, x, z, {...(sorte === 'pos' ? {d: n} : {e: n}), y: T.SUIVI.sol}); this.rangeLigues(); }
  membres(k) { return Object.values(this.e.objets).filter(o => (o.k === 'pos' || o.k === 'ter') && T.caseSuivi(o.x, o.z)?.l === k); }

  /* ---------- mise en place (livret 5.4), d'après le plan de l'âge ---------- */
  nouvelle({age = 0, fin = age, mode = 'classique', seuil = 100, nom = '', id}) {
    age = Math.max(0, Math.min(3, age | 0)); fin = Math.max(age, Math.min(3, fin | 0)); const P = this.D.plans[age], joueurs = {}, droits = this.e.droits, seq = this.seq + 1; for (const [c, j] of Object.entries(this.e.joueurs)) joueurs[c] = {p: j.p, d: null, s: j.s};
    this.e = {...this.vide(), id: id || 'p' + Date.now().toString(36) + hasard(1296).toString(36), nom: String(nom || '').trim().slice(0, 60) || 'Partie de ' + P.age, age, fin, mode: MODES[mode] ? mode : 'classique', seuil: Math.max(1, seuil | 0), dec: P.age, joueurs, droits, dom: {...P.dom}, ligue: age === 2 ? 1 : age === 3 ? 3 : 0, cree: Date.now()};
    this.seq = seq; this.histo = []; this.cliche = null; this.avp = null;
    for (const {c, x, z} of this.repere) {
      const m = P.marq[c.id]; if (!m) continue;
      if (m.se) this.nouveau(m.se === 2 ? 'el' : 'se', x, z, {a: 45});
      if (m.dec) { this.nouveau('dec', x, z); this.e.con[c.id] = 1; }
      if (m.d) this.nouveau('pos', x, z, {d: m.d}); if (m.e) { this.nouveau('ter', x, z, {e: m.e}); this.e.con[c.id] = 1; }
      if (m.f) this.nouveau('fort', x, z); if (m.emp) this.nouveau('emp', x, z);
    }
    const [cx, cz] = T.posDecennie(P.age); this.nouveau('cal', cx, cz);
    for (let i = 0; i < 4; i++) this.nouveau('de', T.PISTE.x - 36 + (i % 2) * 72, T.PISTE.z - 30 + (i >> 1) * 60, {v: i + 3, c: i < 2 ? 0 : 1});
    for (const d of this.D.dyns) { const v = P.val[d.id]; if (v && d.liv[age]) { this.ajouteLigne(d.id); this.e.suz[d.id] = v.suz; } }
    for (const k of Object.keys(this.e)) if (k !== 'objets' && k !== 'journal' && k !== 'seq') this.sale.add(k);
    this.synchro(); this.note(`Nouvelle partie : âge des ${P.nom}, ${P.age}. Le plateau est installé selon le plan de l'âge.`, '', 'e');
  }
  /** Les dynasties du plateau de suivi, avec ce que vaut leur domaine aujourd'hui. */
  jouables() { const B = this.bilan(); return this.e.lignes.map((d, r) => d && {d, r, b: B[d] || null, pris: this.joueurDe(d)}).filter(Boolean); }
  choisir(cle, d, mj) {
    const e = this.e, j = e.joueurs[cle]; if (!j) return 'Joueur inconnu.'; if (j.d === (d || null)) return null; if (e.etape > 0 && !mj) return 'La partie est lancée : le maître du jeu seul déplace les pions de joueur.'; let r = -1;
    if (d) { r = this.ligneDyn(d); if (r < 0) return 'Cette dynastie n’est pas sur le plateau de suivi.'; const q = this.joueurDe(d); if (q) return `Les ${this.nomDyn(d)} sont déjà dirigés par ${e.joueurs[q].p}.`; if (!this.bilan()[d]) return `Les ${this.nomDyn(d)} n’ont plus aucune cité.`; }
    if (j.d) this.libere(cle); if (d) { j.d = d; this.prendDyn(d, r); } this.meta('joueurs', 'tour'); return null;
  }
  /** Un joueur prend une dynastie : trésorerie égale au revenu, 10 or au moins, et effectifs au complet (3.2 et 5.4). Une ligne déjà remplie est reprise telle quelle. */
  prendDyn(d, r) {
    const e = this.e, B = this.bilan()[d]; e.depart[d] ??= B.p; this.meta('depart');
    if (!['t', 'a1', 'a2', 'f1', 'f2'].some(k => this.valeur(r, k))) { this.regle(r, 't', Math.max(10, B.r)); this.regle(r, 'a1', Math.ceil(B.p / 2)); this.regle(r, 'a2', Math.floor(B.p / 2)); this.regle(r, 'f1', Math.ceil(B.nav / 2)); this.regle(r, 'f2', Math.floor(B.nav / 2)); if (!Object.values(e.objets).some(o => (o.k === 'arm' || o.k === 'flo') && o.d === d)) this.poserPions(d, B); }
    if (e.etape > 0) { if (!e.tour.ordre.includes(d)) e.tour.ordre.push(d); } else e.tour.ordre = [];          // un nouveau venu relance l'ordre du jeu
  }
  poserPions(d, B = this.bilan()[d]) {
    const pose = (k, i, c) => this.posePres(k, c, {d, i});
    const P = this.e.etape === 0 ? this.D.plans[this.e.age].pions.filter(p => p.d === d) : []; if (P.length) { for (const p of P) pose(p.k === 'A' ? 'arm' : 'flo', p.i + 1, p.c); return; }
    for (const k of ['arm', 'flo']) this.garnisons(d, k).slice(0, 2).forEach((c, i, L) => { pose(k, i + 1, c); if (L.length === 1) pose(k, 2, c); });
  }
  /** Les cités d'une dynastie où placer un pion, la meilleure d'abord. */
  garnisons(d, k) { const e = this.e, R = this.registre(), s = this.bilan(R)[d]?.suz; return Object.entries(R).filter(([, v]) => e.dom[v.e] === d && !v.occ && !v.rev && (k === 'arm' || v.port)).sort((a, b) => (b[1].e === s) - (a[1].e === s) || b[1].lv - a[1].lv).map(q => q[0]); }
  remetPion(d, k, i) { if (this.objets(k).some(o => o.d === d && o.i === i)) return; const c = this.garnisons(d, k)[0]; if (c) this.posePres(k, c, {d, i}); }
  posePres(k, c, plus) { const [x, z] = placePion(this.e.objets, k, this.lieu[c]); return this.nouveau(k, x, z, {...plus, v: c, a: k === 'flo' ? 20 : 0}); }
  /** Le joueur rend sa dynastie. Pendant la mise en place, sa ligne se vide ; ensuite, elle attend son remplaçant. */
  libere(cle) {
    const e = this.e, j = e.joueurs[cle], d = j?.d; if (!d) return; if (e.etape === 0) { this.videLigne(d); delete e.depart[d]; this.meta('depart'); }
    j.d = null; const t = e.tour, i = t.ordre.indexOf(d); if (i >= 0) { t.ordre.splice(i, 1); if (i < t.i) t.i--; if (t.i >= t.ordre.length) t.i = 0; } delete e.tirage[d]; delete e.succ[d]; this.meta('joueurs', 'tour', 'tirage', 'succ');
  }
  videLigne(d) { const r = this.ligneDyn(d); if (r >= 0) { for (const k of ['t', 'a1', 'a2', 'f1', 'f2']) this.regle(r, k, 0); for (const k of ['al', 'ri']) for (const s of ['pos', 'ter']) for (const o of this.dansCase(r, k, s)) this.retire(o.id); } for (const o of Object.values(this.e.objets)) if ((o.k === 'arm' || o.k === 'flo') && o.d === d) this.retire(o.id); }
  inscrit(cle, pseudo) {           // un compte vient s'asseoir ; il garde sa dynastie d'une séance à l'autre
    let j = this.e.joueurs[cle]; if (!j) { const pris = new Set(Object.values(this.e.joueurs).map(x => x.s)); let s = 0; while (pris.has(s)) s++; j = this.e.joueurs[cle] = {p: pseudo, d: null, s}; this.meta('joueurs'); this.note(`${pseudo} rejoint la table.`); }
    else if (j.p !== pseudo) { j.p = pseudo; this.meta('joueurs'); } this.pionsJoueurs(); this.cliche = null; return j;
  }
  /** Un État change de dynastie, ou n'en a plus. */
  rattache(n, d) {
    const e = this.e, av = e.dom[n] || ''; if (av === (d || '')) return null; if (d && this.ajouteLigne(d) < 0) return 'Dynastie inconnue.'; e.dom[n] = d || ''; for (const x in e.suz) if (e.suz[x] === n) delete e.suz[x]; this.meta('dom', 'suz');
    if (d) for (const r of e.lignes.keys()) for (const k of ['al', 'ri']) for (const o of this.dansCase(r, k, 'ter')) if (o.e === n && this.joueurDe(d)) this.retire(o.id);       // une dépendance n'a plus de diplomatie propre (2.3)
    this.note(d ? `${n} : cet État rejoint le domaine des ${this.nomDyn(d)}.` : `${n} : cet État n’appartient plus à aucune dynastie.`, '', 'e'); return null;
  }
  /** Proclamation (9.3) : des États, ou des cités, prennent un autre nom ; les marqueurs sont remplacés, rien d'autre ne change. */
  proclame({de = [], en, c = [], d, si}) {
    const e = this.e; en = nomEtat(en); if (!en) return 'Donne le nouveau nom de l’État.'; c = Array.isArray(c) ? c.filter(i => this.lieu[i]) : []; if (d && !this.dyn[d]) return 'Dynastie inconnue.'; const S = new Set((Array.isArray(de) ? de : [de]).map(nomEtat).filter(n => n && n !== en)); if (!S.size && !c.length && d == null) return 'Rien à proclamer.'; const V = this.piles(), ex = [...S].filter(n => Object.values(V).some(P => P.ter.some(o => o.e === n))); let nb = 0;
    if (S.size && !ex.length && !c.length) return `${[...S].join(', ')} : aucun marqueur de cet État n’est sur la carte.`; const maison = d ?? e.dom[en] ?? ''; const heritier = d ?? (ex.map(n => e.dom[n]).find(Boolean) || maison || '');
    for (const o of Object.values(e.objets)) if ((o.k === 'ter' || o.k === 'gris') && S.has(o.e)) { o.e = en; this.maj(o); }
    for (const id of c) { const P = V[id]; if (!P?.ter.length || si && P.ter[0].e !== si) continue; for (const o of P.ter.slice(1)) this.retire(o.id); if (P.ter[0].e !== en) { P.ter[0].e = en; this.maj(P.ter[0]); nb++; } }
    for (const n of S) { delete e.dom[n]; for (const x in e.suz) if (e.suz[x] === n) e.suz[x] = en; } this.meta('dom', 'suz'); const q = ex.join(' et '); this.note(ex.length ? `Proclamation : ${q} ${ex.length > 1 ? 's’unissent sous le nom de' : 'prend le nom de'} ${en}.` : nb ? `Proclamation : ${en}, ${sing(nb, 'cité')}.` : `Proclamation : ${en}.`, '', 'e');
    if (d == null && !(en in e.dom) || d == null && !e.dom[en]) e.dom[en] = heritier;          // même maison, nouveau nom
    if ((e.dom[en] || '') !== heritier) { const r = this.rattache(en, heritier); if (r) return r; } return null;
  }

  /* ---------- déroulement ---------- */
  nomDyn(d) { return this.dyn[d]?.n || d; }
  ordreParSieges(premier) { const L = this.assis(), s = d => this.e.joueurs[this.joueurDe(d)]?.s ?? 99; L.sort((a, b) => s(a) - s(b)); const i = Math.max(0, L.indexOf(premier)); return [...L.slice(i), ...L.slice(0, i)]; }
  tireOrdre(d) {
    const T4 = this.e.tirage; if (T4[d] && !T4[d].re) return 'Tu as déjà lancé les dés pour l’ordre du jeu.'; const v = [d6(), d6()]; T4[d] = {v}; this.montreDes(v); this.note(`${this.nomDyn(d)} lancent pour l'ordre du jeu : ${v[0]} + ${v[1]} = ${v[0] + v[1]}.`, '', 'd');
    const L = this.assis(); if (L.every(x => T4[x] && !T4[x].re)) {
      const s = x => T4[x].v[0] + T4[x].v[1], enLice = L.filter(x => !T4[x].out), m = Math.max(...enLice.map(s)), ex = enLice.filter(x => s(x) === m);
      if (ex.length > 1) { for (const x of L) T4[x].out = ex.includes(x) ? 0 : 1; for (const x of ex) T4[x].re = 1; this.note(`Égalité à ${m} : ${ex.map(x => this.nomDyn(x)).join(' et ')} relancent.`, '', 'd'); }
      else { this.e.tour = {ordre: this.ordreParSieges(ex[0]), i: 0, act: 1}; this.e.seance = 0; this.meta('tour', 'seance'); this.note(`${this.nomDyn(ex[0])} commencent ; on tourne ensuite dans le sens des aiguilles d'une montre.`, '', 'e'); }
    } this.meta('tirage'); return null;
  }
  succession(d) {
    if (this.e.etape !== 1) return 'Le jet de succession se fait à la première étape de la décennie.'; if (SANS_JET.has(d)) return `${this.nomDyn(d)} ne lancent pas les dés de succession (livret 7.1).`; if (this.e.succ[d]) return 'Le jet de cette décennie est déjà fait.';
    const v = [d6(), d6()], s = v[0] + v[1], r = s === 2 || s === 12 ? 'crise' : s <= 5 ? 'heritier' : 'stable'; this.e.succ[d] = {v, r}; this.meta('succ'); this.montreDes(v);
    this.note(`Succession, ${this.nomDyn(d)} : ${v[0]} + ${v[1]} = ${s}. ` + (r === 'crise' ? 'Aucun héritier reconnu : crise de succession.' : r === 'heritier' ? 'Un héritier monte sur le trône ; les revenus de la décennie sont divisés par deux.' : 'Le souverain se maintient.'), '', 'd');
    if (r !== 'stable' && this.dynEmpereur() === d) this.note(`L'empereur est mort : une élection a lieu avant les événements (livret 8.1).`, '', 'e'); return null;
  }
  /** Le maître du jeu lance les dés d'un État sans joueur : empereur, ou trône sur lequel un joueur a un droit (7.2 et 8). */
  succEtat(n) { const v = [d6(), d6()], s = v[0] + v[1]; this.montreDes(v); this.note(`Succession, ${n} : ${v[0]} + ${v[1]} = ${s}. ` + (s === 2 || s === 12 ? 'Aucun héritier reconnu : ceux qui ont un droit de succession peuvent le faire valoir.' : s <= 5 ? 'Un héritier monte sur le trône.' : 'Le souverain se maintient.'), '', 'd'); return null; }
  dynEmpereur() { const n = this.empereur()?.e; return n ? this.e.dom[n] || null : null; }
  empereur() { const V = this.piles(); for (const {c} of this.repere) if (V[c.id].emp) return {c: c.id, e: V[c.id].ter[0]?.e || null}; return null; }
  montreDes(v, ids) { const D = ids ? ids.map(i => this.e.objets[i]).filter(Boolean) : this.objets('de').sort((a, b) => (a.c || 0) - (b.c || 0)).slice(0, v.length); D.forEach((o, i) => this.roule(o, v[i])); }
  /** Dés d'un duel : le clair pour le premier camp, le rouge pour le second. */
  montreDuel(a, b) { const L = this.objets('de'); this.montreDes([a, b], [L.find(o => !o.c)?.id, L.find(o => o.c)?.id]); }
  roule(o, v) { const R = T.PISTE.r - 22; for (let i = 0; i < 30; i++) { const u = Math.random() * 6.283, q = Math.sqrt(Math.random()) * R; o.x = r1(T.PISTE.x + Math.cos(u) * q); o.z = r1(T.PISTE.z + Math.sin(u) * q); if (!Object.values(this.e.objets).some(p => p !== o && p.k === 'de' && Math.hypot(p.x - o.x, p.z - o.z) < 23)) break; }
    o.a = Math.floor(Math.random() * 360); o.y = 0; o.v = v; o.j = (o.j || 0) + 1; this.maj(o); }
  actif() { return this.e.etape === 4 ? this.e.tour.ordre[this.e.tour.i] || null : null; }
  entre(n) {                       // début d'une étape
    const e = this.e; e.etape = n; e.an = 1; this.meta('etape', 'an');
    if (n === 1) { e.succ = {}; e.percu = {}; e.renf = {}; e.mob = {}; e.dem = {}; e.raid = null; this.meta('succ', 'percu', 'renf', 'mob', 'dem', 'raid'); if (e.mode === 'cumul') { const B = this.bilan(), L = this.assis(); for (const d of L) e.cumul[d] = (e.cumul[d] || 0) + (B[d]?.p || 0); this.meta('cumul'); this.note('Puissance cumulée : ' + L.map(d => `${this.nomDyn(d)} ${e.cumul[d]}`).join(', ') + '.', '', 'e'); } }
    if (n === 4) { if (!e.tour.ordre.length) e.tour.ordre = this.ordreParSieges(); e.tour.i = 0; e.tour.act = 1; this.meta('tour'); }
    if (n === 2) { this.note(`Les événements de la décennie ${e.dec}.`, '', 'e'); this.decouvre(); }
    if (n >= 1 && n <= 8 && n !== 2) this.note(`${ETAPES[n].n} (livret ${ETAPES[n].r}).`, '', 'e');
  }
  /** Les cités atteintes par les explorateurs reçoivent leur marqueur dans la décennie où ils y ont accosté. */
  decouvre() {
    const e = this.e, V = this.piles(), L = []; for (const {c, x, z} of this.repere) if (c.ex && c.ex <= e.dec && !e.con[c.id] && !V[c.id].ter.length) { e.con[c.id] = 1; this.nouveau('dec', x, z); L.push(c.n); }
    if (L.length) { this.avp = null; this.meta('con'); this.note(`Cités découvertes : ${L.join(', ')}.`, '', 'e'); }
  }
  suivant() {
    const e = this.e; if (!e.id) return 'Crée d’abord une partie.';
    if (e.etape === 0) { if (!e.tour.ordre.length) { e.tour.ordre = this.ordreParSieges(); this.meta('tour'); } const B = this.bilan(); for (const d of this.assis()) e.depart[d] = B[d]?.p || 0; this.meta('depart'); this.note(`La partie commence : décennie ${e.dec}.`, '', 'e'); this.entre(1); }
    else if (e.etape === 4) this.finTour();
    else if (e.etape === 5 && e.an < 10) { e.an++; this.meta('an'); this.note(`Campagnes, ${e.an}e phase annuelle.`, '', 'e'); }
    else if (e.etape === 8) this.avance();
    else if (e.etape < 8) this.entre(e.etape + 1);
    return null;
  }
  finTour() {
    const t = this.e.tour; if (!t.ordre.length) return this.entre(5); if (t.act < 2) { t.act = 2; } else { t.act = 1; t.i++; if (t.i >= t.ordre.length) { t.i = 0; this.meta('tour'); return this.entre(5); } this.note(`À ${this.nomDyn(t.ordre[t.i])} de jouer.`, '', 'e'); } this.meta('tour');
  }
  /** Le classement selon le mode de victoire (3.1) : [[dynastie, valeur, puissance], …]. */
  classement() { return classement(this.e, this.bilan()); }
  avance() {
    const e = this.e, fin = this.D.plans[e.fin].age + 100; if (e.mode === 'seuil') { const B = this.bilan(), g = this.assis().filter(d => (B[d]?.p || 0) >= e.seuil); if (g.length) { e.etape = 9; this.meta('etape'); this.note(`Seuil de ${e.seuil} atteint : ${g.map(d => `${this.nomDyn(d)} (${B[d].p})`).join(', ')}.` + (g.length > 1 ? ' Le meilleur jet de dé l’emporte.' : ''), '', 'e'); return; } }
    e.dec += 10; const c = this.objets('cal')[0], [x, z] = T.posDecennie(e.dec); if (c) this.pose(c.id, x, z, 0); else this.nouveau('cal', x, z); this.meta('dec');
    if (e.dec >= fin) { e.etape = 9; this.meta('etape'); this.note(`Fin de la partie en ${e.dec}. ` + this.classement().map(([d, v]) => `${this.nomDyn(d)} ${e.mode === 'ascension' ? '× ' + v.toFixed(2).replace('.', ',') : v}`).join(', ') + '.', '', 'e'); return; }
    this.note(`Le calendrier avance : décennie ${e.dec}.`, '', 'e'); this.entre(1);
  }
  precedent() {
    const e = this.e; if (e.etape === 4 && (e.tour.act === 2 || e.tour.i > 0)) { if (e.tour.act === 2) e.tour.act = 1; else { e.tour.i--; e.tour.act = 2; } this.meta('tour'); }
    else if (e.etape === 5 && e.an > 1) { e.an--; this.meta('an'); } else if (e.etape > 0) { e.etape = e.etape === 9 ? 8 : e.etape - 1; if (e.etape === 4) { e.tour.i = Math.max(0, e.tour.ordre.length - 1); e.tour.act = 2; this.meta('tour'); } if (e.etape === 5) { e.an = 1; this.meta('an'); } this.meta('etape'); } this.note(`Retour à l'étape ${ETAPES[e.etape].n}.`, '', 'e'); return null;
  }

  /* ---------- or ---------- */
  /** Livret 10.1 : le revenu s'ajoute à la trésorerie, plafonnée à trois fois le revenu de la décennie, ou à 15 or. Les atouts qui rapportent sans négocier sont comptés ici. */
  percevoir(d, {soie} = {}) {
    const e = this.e, r = this.ligneDyn(d); if (r < 0) return 'Cette dynastie n’a pas de ligne sur le plateau de suivi.'; if (soie && (soie === d || !this.joueurDe(soie))) return 'La soie se partage avec une autre dynastie de joueur.';
    const B = this.bilan()[d], plein = this.valeur(r, 'r'), moitie = e.succ[d]?.r === 'heritier', v = moitie ? Math.floor(plein / 2) : plein, L = [`${v} or` + (moitie ? ` (${plein} divisé par deux, un héritier vient de monter sur le trône)` : '')]; let plus = 0;
    if (d === 'wittelsbach' && B?.etats.length > 1) { const n = 2 * (B.etats.length - 1); plus += n; L.push(`${n} or de ses dépendances`); }
    if (d === DY.austria) { if (e.raid?.ok) L.push(`la flotte de l'or est aux ${this.nomDyn(e.raid.d)}`); else { plus += 10; L.push(`10 or de la flotte d'Amérique`); } }
    if (d === DY.sefevides && soie) { plus += 3; L.push('3 or de la soie'); }
    const av = this.valeur(r, 't'), max = plafond(v), ap = Math.min(av + v + plus, Math.max(max, 0)), maitre = e.vas[d], tribut = maitre ? Math.min(ap, Math.ceil(v / 4)) : 0; this.regle(r, 't', ap - tribut); e.percu[d] = 1; this.meta('percu');
    this.note(`Revenus, ${this.nomDyn(d)} : ${L.join(', ')} ; trésorerie ${ap - tribut}` + (ap < av + v + plus ? `, ${av + v + plus - ap} or perdus au-delà du plafond de ${max}` : '') + (tribut ? `, après un tribut de ${tribut} or aux ${this.nomDyn(maitre)}` : '') + '.');
    if (tribut) { const m = this.ligneDyn(maitre); if (m >= 0) this.ajoute(m, 't', tribut); } if (d === DY.sefevides && soie) { this.ajoute(this.ligneDyn(soie), 't', 3); this.note(`La route de la soie rapporte 3 or aux ${this.nomDyn(soie)}.`); } return null;
  }
  paie(d, v, m, qui) { const r = this.ligneDyn(d); if (r < 0) return 'Choisis d’abord une dynastie.'; const t = this.valeur(r, 't'); if (t < v) return `Ta trésorerie ne suffit pas : il manque ${v - t} or.`; this.regle(r, 't', t - v); this.note(`${qui} paie ${v} or${m ? ' : ' + String(m).slice(0, 80) : ''}.`); return null; }
  /** Atout des De Austria : la flotte de l'or peut être attaquée avant d'arriver. */
  attaqueFlotte(d, i) {
    const e = this.e, A = DY.austria, r = this.ligneDyn(d), k = 'f' + (i === 2 ? 2 : 1); if (e.etape !== 3 || !this.joueurDe(A) || e.percu[A]) return 'La flotte de l’or n’est pas en mer.'; if (d === A) return 'C’est ta propre flotte.'; if (e.raid) return 'La flotte de l’or a déjà été attaquée cette décennie.'; if (this.valeur(r, k) < 3) return 'Il faut au moins trois navires dans cette flotte.';
    const a = d6(), b = d6(), ok = a > b; this.montreDuel(a, b); e.raid = {d, ok: ok ? 1 : 0}; this.meta('raid'); if (ok) this.ajoute(r, 't', 10); else this.ajoute(r, k, -3); this.note(`La flotte de l'or : ${this.nomDyn(d)} ${a}, ${this.nomDyn(A)} ${b}. ` + (ok ? `Les ${this.nomDyn(d)} s'emparent des 10 or.` : `L'attaque échoue : trois navires perdus.`), '', 'd'); return null;
  }

  /* ---------- batailles et sièges (12.3 à 12.6) ---------- */
  /** Les forces nommées par l'écran : pions de joueur {d, i} ou pions gris {g}. */
  forces(L, mer) {
    const F = [], vu = new Set(); for (const q of (Array.isArray(L) ? L : []).slice(0, 12)) {
      if (q?.g) { const o = this.e.objets[q.g]; if (o?.k !== 'gris' || vu.has(q.g)) continue; vu.add(q.g); if (o.n > 0) F.push({g: o.id, n: o.n}); }
      else { const r = this.ligneDyn(q?.d), i = q?.i === 2 ? 2 : 1, c = q?.d + i; if (r < 0 || vu.has(c)) continue; vu.add(c); const n = this.valeur(r, (mer ? 'f' : 'a') + i); if (n > 0) F.push({d: q.d, i, n}); } } return F;
  }
  nomForces(L) { const N = [...new Set(L.map(f => f.d ? this.nomDyn(f.d) : this.e.objets[f.g]?.e || 'troupe sans nom'))]; return N.length > 1 ? N.slice(0, -1).join(', ') + ' et ' + N[N.length - 1] : N[0] || ''; }
  /** Retire k unités à un camp, sur le plus gros pion d'abord ; un pion vidé quitte la carte, et l'armée d'une flotte coulée se perd avec elle. */
  perd(L, k, mer) {
    for (let n = Math.max(0, k); n > 0;) { const f = L.filter(q => q.n > 0).sort((a, b) => b.n - a.n)[0]; if (!f) break; const x = Math.min(n, f.n); f.n -= x; n -= x; }
    for (const f of L) {
      if (f.g) { const o = this.e.objets[f.g]; if (!o) continue; if (o.n !== f.n) { o.n = f.n; this.maj(o); } if (!f.n) this.retire(o.id); continue; }
      const r = this.ligneDyn(f.d), c = (mer ? 'f' : 'a') + f.i; if (r >= 0 && this.valeur(r, c) !== f.n) this.regle(r, c, f.n); if (!f.n) for (const o of this.objets(mer ? 'flo' : 'arm').filter(q => q.d === f.d && q.i === f.i)) { for (const p of this.passagers(o.id)) { if (p.k === 'arm') { const s = this.ligneDyn(p.d); if (s >= 0) this.regle(s, 'a' + p.i, 0); this.note(`L'armée transportée par les ${this.nomDyn(p.d)} est perdue avec sa flotte.`, '', 'd'); } this.retire(p.id); } this.retire(o.id); }
    }
  }
  engage(L, mer) { for (const f of L) if (f.d) this.e.mob[`${f.d}:${mer ? 'f' : 'a'}${f.i}`] = 1; this.meta('mob'); }
  bataille(c, d, mj) {
    const e = this.e, b = e.bat, nb = v => Math.max(-6, Math.min(9, v | 0)); if (c.f === 'ouvre') {
      if (b && !b.fin) return 'Une bataille est déjà en cours : finissez-la d’abord.'; if (e.etape !== 5 && !mj) return 'Les batailles se livrent pendant les campagnes.'; const mer = c.mer ? 1 : 0, A = this.forces(c.A, mer), D = this.forces(c.D, mer); if (!A.length || !D.length) return `Il faut des ${mer ? 'navires' : 'soldats'} dans chaque camp.`; if (A.some(f => D.some(g => f.d ? f.d === g.d : f.g === g.g))) return 'Une même force ne peut pas être dans les deux camps.'; if (!mj && ![...A, ...D].some(f => f.d === d)) return 'Tu n’es pas dans cette bataille.';
      const S = L => L.reduce((s, f) => s + f.n, 0), camp = (L, q = {}) => ({L, n0: S(L), n: S(L), b: nb(q.b), p1: nb(q.p1), nom: this.nomForces(L), t: String(q.t || '').slice(0, 160)}); e.bat = {mer, v: this.cite[c.v] ? c.v : '', A: camp(A, c.qa), D: camp(D, c.qd), l: [], fin: 0}; this.engage([...A, ...D], mer); this.meta('bat');
      this.note(`Bataille${mer ? ' navale' : ''}${e.bat.v ? ', ' + this.cite[e.bat.v].n : ''} : ${e.bat.A.nom} (${e.bat.A.n0}) contre ${e.bat.D.nom} (${e.bat.D.n0}).`, '', 'e'); return null;
    }
    if (!b) return 'Aucune bataille n’est en cours.'; const mien = q => b[q].L.some(f => f.d === d), hors = !mj && !mien('A') && !mien('D');
    if (c.f === 'ferme') { if (hors) return 'Tu n’es pas dans cette bataille.'; if (!b.fin && !mj) return 'La bataille n’est pas finie : repli, ou nouveau jet.'; e.bat = null; this.meta('bat'); return null; }
    if (b.fin) return 'Cette bataille est finie.'; const finit = (q, m) => { b.fin = q; this.note(`${m} ${b[q].nom} : victoire, il reste ${sing(b[q].n, b.mer ? 'navire' : 'soldat')}.`, '', 'e'); this.meta('bat'); };
    if (c.f === 'repli') { const q = c.q === 'D' ? 'D' : 'A'; if (!mj && !mien(q)) return 'Seul un joueur de ce camp décide du repli.'; if (!b.l.length) return 'On ne se replie qu’après un premier jet.'; finit(q === 'A' ? 'D' : 'A', `${b[q].nom} : repli.`); return null; }
    if (c.f !== 'jet') return 'Commande inconnue.'; if (hors) return 'Tu n’es pas dans cette bataille.';
    const vasa = q => b[q].L.some(f => f.d === DY.vasa), na = vasa('D') ? 0 : bonusNombre(b.A.n, b.D.n), nd = vasa('A') ? 0 : bonusNombre(b.D.n, b.A.n), un = !b.l.length, v = [d6(), d6()], ba = b.A.b + na + (un ? b.A.p1 : 0), bd = b.D.b + nd + (un ? b.D.p1 : 0), ta = v[0] + ba, td = v[1] + bd, ec = Math.abs(ta - td); this.montreDuel(v[0], v[1]);
    const pa = ta <= td ? Math.min(b.A.n, pertes(b.A.n0, ec)) : 0, pd = td <= ta ? Math.min(b.D.n, pertes(b.D.n0, ec)) : 0; this.perd(b.A.L, pa, b.mer); this.perd(b.D.L, pd, b.mer); b.A.n -= pa; b.D.n -= pd; b.l.push([v[0], ba, v[1], bd, pa, pd]); this.meta('bat');
    const t = (x, y) => `${x}${y ? ' ' + signe(y) + ' = ' + (x + y) : ''}`; this.note(`Jet ${b.l.length} : ${b.A.nom} ${t(v[0], ba)}, ${b.D.nom} ${t(v[1], bd)}. ` + `${ec ? 'Écart ' + ec : 'Égalité'}. Pertes : ${[pa && `${b.A.nom} ${pa} (reste ${b.A.n})`, pd && `${b.D.nom} ${pd} (reste ${b.D.n})`].filter(Boolean).join(', ')}.`, '', 'd');
    if (!b.A.n && !b.D.n) { b.fin = 'X'; this.note('Les deux camps sont anéantis.', '', 'e'); } else if (!b.A.n || !b.D.n) finit(b.A.n ? 'A' : 'D', `${b.A.n ? b.D.nom : b.A.nom} : plus une unité.`); return null;
  }
  siege(c, d, mj) {
    const e = this.e; if (e.etape !== 5 && !mj) return 'Les sièges se mènent pendant les campagnes.'; const q = this.lieu[c.v], L = this.forces(c.L, 0); if (!q) return 'Choisis la cité assiégée.'; if (!L.length) return 'Choisis au moins une armée.'; if (!mj && !L.some(f => f.d === d)) return 'Il faut ton armée pour mener ce siège.';
    const v = this.registre()[q.c.id]; if (!v) return 'Cette cité n’a pas de propriétaire : elle se colonise.'; const n = L.reduce((s, f) => s + f.n, 0), lv = v.lv, min = lv * (v.fort ? 2 : 1); if (n < min) return `Il faut au moins ${min} soldats pour assiéger ${q.c.n} : ils sont ${n}.`; const chef = L.find(f => f.d) || L[0], sien = chef.d ? e.dom[v.e] === chef.d : v.e === e.objets[chef.g]?.e; if (!v.occ && sien) return 'Cette cité est déjà à toi.';
    const plus = [[Math.floor(n / 10), 'nombre'], [c.fl && q.c.port ? 1 : 0, 'blocus du port'], [sien ? 2 : 0, 'reprise de sa propre cité'], [Math.max(-6, Math.min(9, c.b | 0)), 'atouts et événements']].filter(x => x[0]), de = d6(), at = plus.reduce((s, x) => s + x[0], de), df = lv + (v.fort ? 2 : 0) + (q.c.ter === 'montagne' ? 1 : 0), ok = at >= df; this.montreDes([de]); this.engage(L, 0);
    this.note(`Siège de ${q.c.n} par ${this.nomForces(L)} : ${de}${plus.map(x => ` ${signe(x[0])} (${x[1]})`).join('')} = ${at}, contre ${df}. ` + (ok ? 'La cité est prise.' : ''), '', 'd');
    if (!ok) { const k = Math.min(n, Math.ceil(n / 10)); this.perd(L, k, 0); this.note(`L'assaut manqué coûte ${sing(k, 'soldat')}.`, '', 'd'); return null; }
    const ter = this.piles()[q.c.id].ter, B = this.bilan(), nom = chef.d ? B[chef.d]?.suz || c.e : e.objets[chef.g]?.e; for (const o of ter.slice(1)) this.retire(o.id); if (!sien && nom) this.nouveau('ter', q.x, q.z, {e: nom, y: 60}); return null;
  }

  /* ---------- cartes Événement (maître du jeu) ---------- */
  revele(id, f) {
    const e = this.e, q = this.carte[id]; if (!q) return 'Carte inconnue.'; const p = this.objets('carte'); if (p.some(o => o.c === id)) return 'Cette carte est déjà sur la table.';
    let n = 0; const max = T.DEVOILEES.cols * T.DEVOILEES.rows, occupe = i => { const [x, z] = T.placeCarte(i); return p.some(o => Math.abs(o.x - x) < 40 && Math.abs(o.z - z) < 66); }; while (n < max && occupe(n)) n++; const [x, z] = T.placeCarte(n % max);
    this.nouveau('carte', x, z, {c: id, d: q.d, f: f ?? (q.d && this.joueurDe(q.d) ? 0 : 1)}); if (!e.cartes.tirees.includes(id)) e.cartes.tirees.push(id); this.meta('cartes'); return null;
  }
  /** Distribue la décennie : les communes et celles des dynasties sans joueur sont lues à tous, les autres restent face cachée pour leur joueur. */
  distribue() {
    const e = this.e, L = (this.parDec[e.dec] || []).filter(i => !e.cartes.tirees.includes(i)); if (!L.length) return 'Toutes les cartes de la décennie sont distribuées.'; for (const i of L) this.revele(i);
    const J = L.map(i => this.carte[i].d).filter(d => d && this.joueurDe(d)); this.note(`${sing(L.length, 'carte')} de ${e.dec} sur la table` + (J.length ? `, dont ${J.length > 1 ? 'celles' : 'celle'} des ${J.map(d => this.nomDyn(d)).join(', des ')}, face cachée.` : '.'), '', 'e'); return null;
  }
  echues() { return this.objets('carte').filter(o => { const q = this.carte[o.c]; return q && q.fin && q.fin < this.e.dec; }); }

  /* ---------- commandes ---------- */
  /** Garde l'état d'avant chaque geste pour pouvoir l'annuler. */
  photo() { const {objets, journal, seq, n, ...m} = this.e; return JSON.stringify([objets, m]); }
  /** cle : le compte qui demande. Renvoie null si tout va bien, sinon la raison du refus. */
  traite(cle, c) {
    const av = this.cliche ?? this.photo(), r = this.fait(cle, c); if (r) { this.cliche = null; return r; } this.synchro(); const ap = this.photo();
    if (ap !== av && !SANS_TRACE.has(c.o) && !(c.o === 'mj' && (c.f === 'annule' || c.f === 'nouvelle'))) { this.histo.push(av); if (this.histo.length > 40) this.histo.shift(); } this.cliche = ap; return null;
  }
  annule() {
    const s = this.histo.pop(); if (!s) return 'Rien à annuler.'; const [O, m] = JSON.parse(s), e = this.e; for (const id of new Set([...Object.keys(e.objets), ...Object.keys(O)])) { const a = e.objets[id], b = O[id]; if (JSON.stringify(a) === JSON.stringify(b)) continue; if (b) e.objets[id] = b; else delete e.objets[id]; this.touches.add(id); }
    for (const [c, j] of Object.entries(e.joueurs)) if (!m.joueurs[c]) m.joueurs[c] = {...j, d: null}; for (const [k, v] of Object.entries(m)) if (JSON.stringify(e[k]) !== JSON.stringify(v)) { e[k] = v; this.meta(k); } this.avp = null; this.note('Le maître du jeu annule le dernier geste.', '', 'e'); return null;
  }
  fait(cle, c) {
    const e = this.e, mj = this.estMJ(cle), j = e.joueurs[cle], qui = j?.p || (mj ? 'Mxgistral' : ''); if (!j && !mj) return 'Entre d’abord dans cette partie.'; if (!e.id) return 'Cette partie n’existe plus.';
    const O = e.objets, d = j?.d || null, piece = i => typeof i === 'string' && Object.hasOwn(O, i) ? O[i] : undefined, nombre = v => typeof v === 'number' && Number.isFinite(v), sansDyn = 'Choisis d’abord une dynastie.';
    switch (c.o) {
      case 'pose': {
        const L = (Array.isArray(c.l) ? c.l : []).slice(0, 200).filter(q => Array.isArray(q) && piece(q[0])); if (!L.length) return 'Cette pièce n’est plus sur la table.'; if (!L.every(q => nombre(q[1]) && nombre(q[2]) && (q[3] == null || nombre(q[3])))) return 'Cette place n’existe pas.';
        for (const [id, x, z] of L) { const p = this.peut(cle, O[id]); if (p !== true) return p; const q = destination(e, cle, O[id], x, z); if (q !== true) return q; }
        if (L.length === 1) { const [id, x, z] = L[0], o = O[id], de = T.caseSuivi(o.x, o.z), vers = T.caseSuivi(x, z);
          if (o.k === 'jou') return this.posePion(cle, o, vers, mj);
          if (o.k === 'ter' && de && (de.k === 'suz' || de.k === 'dep')) return this.etatDepuisLigne(cle, o, de, vers, x, z);
          if (o.k === 'ter' && vers && (vers.k === 'suz' || vers.k === 'dep')) { if (this.repere.some(p => Math.hypot(p.x - o.x, p.z - o.z) < 4.5)) return 'Ce marqueur tient une cité : prends-en un autre dans la réserve.'; const r = this.recoitEtat(o.e, vers); if (!r) this.retire(id); return r; }
          if ((o.k === 'pos' || o.k === 'ter') && vers?.l && de?.l !== vers.l) { this.retire(id); this.entreLigue(vers.l, o.k, o.d || o.e); this.note(`${o.k === 'pos' ? this.nomDyn(o.d) : o.e} : entrée dans la ${T.LIGUES[vers.i][1].toLowerCase()}.`, '', 'e'); return null; }
        } else if (L.some(([id]) => geree(e, O[id]))) return 'Ces pièces du plateau de suivi se déplacent une par une.';
        const av = L.map(([id]) => ({...O[id]})); L.sort((a, b) => O[a[0]].y - O[b[0]].y); const bouge = L.map(q => q[0]);
        for (const id of bouge) O[id].y = 9999; for (const [id, x, z, a, v] of L) { O[id].y = 9999; this.pose(id, x, z, a, v); } this.retombe(av.filter(q => SORTES[q.k].app)); if (e.etape === 5) for (const id of bouge) this.mobilise(O[id]); return null;
      }
      case 'cree': {
        if (!SANS_FIN.has(c.k)) return 'Cette pièce n’a pas de pile.'; const plus = {}; if (nombre(c.a) && c.a) plus.a = ((Math.round(c.a) % 360) + 360) % 360;
        if (c.k === 'pos' || c.k === 'arm' || c.k === 'flo') { if (typeof c.n !== 'string' || !Object.hasOwn(this.dyn, c.n)) return 'Dynastie inconnue.'; plus.d = c.n; }
        if (c.k === 'ter') { const n = nomEtat(c.n); if (!n) return 'État inconnu.'; if (!this.D.etats.includes(n) && !Object.values(O).some(o => o.k === 'ter' && o.e === n) && !mj) return 'État inconnu.'; plus.e = n; }
        if (c.k === 'gris') { plus.e = nomEtat(c.n); plus.n = 0; } if (c.k === 'feuille') plus.m = ['traite', 'mariage', 'emprunt'].includes(c.n) ? c.n : 'traite'; if (c.k === 'dev' || c.k === 'fort') plus.q = e.dec;
        if (c.k === 'arm' || c.k === 'flo') { const p = this.objets(c.k).filter(o => o.d === c.n); if (p.length >= 2) return 'Deux pions de chaque sorte par joueur, pas plus (livret 2.5).'; plus.i = p.some(o => o.i === 1) ? 2 : 1; }
        if (c.k === 'emp' && this.objets('emp').length) return 'Il n’y a qu’un titre impérial : déplace celui qui est sur la table.';
        if (Object.keys(O).length >= 3200) return 'La table est pleine : jette des pièces inutiles.'; const f = {id: '*', k: c.k, x: +c.x || 0, z: +c.z || 0, y: 0, a: 0, ...plus};
        const p = this.peutCreer(cle, f); if (p !== true) return p; const q = destination(e, cle, f, f.x, f.z); if (q !== true) return q; const s = T.caseSuivi(f.x, f.z);
        if (f.k === 'ter' && s && (s.k === 'suz' || s.k === 'dep')) return this.recoitEtat(f.e, s); if ((f.k === 'pos' || f.k === 'ter') && s?.l) { this.entreLigue(s.l, f.k, f.d || f.e); this.note(`${f.k === 'pos' ? this.nomDyn(f.d) : f.e} : entrée dans la ${T.LIGUES[s.i][1].toLowerCase()}.`, '', 'e'); return null; }
        const o = this.nouveau(c.k, f.x, f.z, plus); this.pose(o.id, f.x, f.z, plus.a || 0, c.v); if (typeof c.u === 'string') o.u = c.u.slice(0, 24); return null;
      }
      case 'jette': {
        const L = (Array.isArray(c.l) ? c.l : []).slice(0, 200).map(piece).filter(Boolean); if (!L.length) return 'Cette pièce n’est plus sur la table.'; for (const o of L) { const p = this.peut(cle, o); if (p !== true) return p; if (o.k === 'cal' || o.k === 'de') return 'Cette pièce ne se jette pas.'; }
        if (L.length === 1 && L[0].k === 'jou') return this.choisir(L[0].cl, null, mj); const E = L.filter(o => o.k === 'ter' && ['suz', 'dep'].includes(T.caseSuivi(o.x, o.z)?.k)); if (E.length && !mj && !e.droits.dom) return 'Le maître du jeu garde la main sur les domaines.'; for (const o of E) this.rattache(o.e, '');
        const av = L.map(o => ({...o})); for (const o of L) if (o.k !== 'jou') this.retire(o.id); this.retombe(av); return null;
      }
      case 'tourne': { const o = piece(c.id); if (!o || !nombre(c.a)) return null; const p = this.peut(cle, o); if (p !== true) return p; if (geree(e, o)) return null; this.pose(o.id, o.x, o.z, c.a, o.v); return null; }
      case 'retourne': { const o = piece(c.id); if (!o || o.k !== 'carte') return null; const p = this.peut(cle, o); if (p !== true) return p; o.f = o.f ? 0 : 1; this.maj(o); if (o.f && o.d && !mj) this.note(`${qui} montre sa carte à la table.`, '', 'e'); return null; }
      case 'des': {
        const L = (Array.isArray(c.l) ? c.l : []).slice(0, 8).map(piece).filter(o => o?.k === 'de').slice(0, 4), n = L.length || Math.max(1, Math.min(4, c.n | 0 || 1)); if (!mj && !d) return sansDyn; const v = Array.from({length: n}, d6);
        this.montreDes(v, L.length ? L.map(o => o.id) : null); this.note(`${qui} lance ${n > 1 ? n + ' dés' : 'un dé'} : ${v.join(' + ')}${n > 1 ? ' = ' + v.reduce((a, b) => a + b, 0) : ''}.`, '', 'd'); return null;
      }
      case 'ecrit': { const o = piece(c.id); if (o?.k !== 'feuille') return 'Cette feuille n’est plus sur la table.'; if (o.vu && !mj) return 'Le maître du jeu a validé cette feuille : elle ne change plus.'; if (!mj && !d) return sansDyn; o.t = String(c.t ?? '').slice(0, 1600); o.par = qui; this.maj(o); return null; }
      case 'signe': { const o = piece(c.id); if (o?.k !== 'feuille') return null; if (o.vu) return 'Cette feuille est déjà validée.'; if (!d) return sansDyn; o.sg = (o.sg || []).filter(s => s[0] !== d); if (!c.non) { o.sg.push([d, qui, e.dec]); this.note(`${qui} signe une feuille pour les ${this.nomDyn(d)}.`); } this.maj(o); return null; }
      case 'regle': { const r = c.r | 0, dl = e.lignes[r]; if (r < 0 || r >= T.LIGNES || !dl || !['p', 'r', 't', 'a1', 'a2', 'f1', 'f2'].includes(c.k)) return null; if (e.auto && (c.k === 'p' || c.k === 'r')) return AUTO; if (!mj && (!d || dl !== d)) return 'Cette ligne n’est pas la tienne.'; this.regle(r, c.k, +c.v || 0); return null; }
      case 'dyn': {
        if (c.d != null && typeof c.d !== 'string') return 'Dynastie inconnue.'; const pour = mj && c.pour ? c.pour : cle, J = Object.hasOwn(e.joueurs, pour) ? e.joueurs[pour] : null; if (!J) return 'Joueur inconnu.'; const p = this.choisir(pour, c.d || null, mj); if (!p) this.note(c.d ? `${J.p} dirige les ${this.nomDyn(c.d)}.` : `${J.p} n’a plus de dynastie.`, '', 'e'); return p; }
      case 'ordre': return d ? e.etape === 0 || e.seance ? this.tireOrdre(d) : 'L’ordre se tire à la mise en place et au début de chaque séance.' : sansDyn;
      case 'succ': return d ? this.succession(d) : sansDyn;
      case 'fini': if (this.actif() !== d || !d) return 'Ce n’est pas ton tour.'; this.finTour(); return null;
      case 'percoit': { const q = mj && c.d ? c.d : d; if (!q) return sansDyn; if (e.etape !== 3) return 'Les revenus se perçoivent à la troisième étape de la décennie.'; if (e.percu[q]) return 'Ce revenu est déjà perçu pour la décennie.'; return this.percevoir(q, {soie: typeof c.soie === 'string' && c.soie ? c.soie : ''}); }
      case 'flotteor': return d ? this.attaqueFlotte(d, c.i | 0) : sansDyn;
      case 'paie': { const v = Math.max(1, Math.min(999, c.v | 0)); return this.paie(d, v, c.m, qui); }
      case 'donne': { const v = Math.max(1, Math.min(999, c.v | 0)), r = this.ligneDyn(d), q = this.ligneDyn(c.d); if (r < 0) return sansDyn; if (q < 0 || c.d === d || !this.joueurDe(c.d)) return 'Choisis une autre dynastie de joueur.'; const t = this.valeur(r, 't'); if (t < v) return `Ta trésorerie ne suffit pas : il manque ${v - t} or.`; this.regle(r, 't', t - v); this.ajoute(q, 't', v); this.note(`Les ${this.nomDyn(d)} versent ${v} or aux ${this.nomDyn(c.d)}${c.m ? ' : ' + String(c.m).slice(0, 80) : ''}.`); return null; }
      case 'chantier': { if (!d) return sansDyn; if (e.etape !== 4 || this.actif() !== d) return 'On construit des navires pendant son tour d’action.'; const n = Math.max(1, Math.min(200, c.n | 0)), p = this.paie(d, n * (d === 'doges' ? 1 : 2), `${sing(n, 'navire')} en chantier`, qui); if (p) return p; e.chantier[d] = (e.chantier[d] || 0) + n; this.meta('chantier'); return null; }
      case 'renfort': return d ? this.renforts(mj && c.d ? c.d : d, c) : mj && c.d ? this.renforts(c.d, c) : sansDyn;
      case 'allie': return d ? this.demandeAlliance(d, c, qui) : sansDyn;
      case 'bat': return this.bataille(c, d, mj);
      case 'siege': return this.siege(c, d, mj);
      case 'dit': { const m = String(c.m || '').trim().slice(0, 300); if (m) this.note(m, qui, 'c'); return null; }
      case 'mj': if (!mj) return 'Seul le maître du jeu peut faire cela.'; return this.commandeMJ(c, qui);
    } return 'Commande inconnue.';
  }
  /** Le pion d'un joueur : posé à gauche d'une dynastie, il dit qui la joue. */
  posePion(cle, o, vers, mj) { const d = vers && vers.r >= 0 ? this.e.lignes[vers.r] : null, J = this.e.joueurs[o.cl]; if (vers && vers.r >= 0 && !d) return 'Cette ligne n’a pas de dynastie.'; if (!d && !J?.d) return 'Pose ce pion à gauche d’une dynastie, sur le plateau de suivi.'; const p = this.choisir(o.cl, d, mj); if (!p) this.note(d ? `${J.p} dirige les ${this.nomDyn(d)}.` : `${J.p} n’a plus de dynastie.`, '', 'e'); return p; }
  /** Un marqueur territorial posé sur les colonnes Suzerain ou Dépendances : l'État rejoint cette dynastie. À puissance égale, la colonne Suzerain départage. */
  recoitEtat(n, q) { const e = this.e, d = e.lignes[q.r]; if (!d) return 'Cette ligne n’a pas de dynastie.'; if (!Object.values(this.registre()).some(v => v.e === n)) return `${n} ne possède aucune cité.`; const r = this.rattache(n, d); if (r) return r; if (q.k === 'suz' && e.suz[d] !== n) { e.suz[d] = n; this.meta('suz'); } return null; }
  etatDepuisLigne(cle, o, de, vers, x, z) {
    if (vers && (vers.k === 'suz' || vers.k === 'dep')) return this.recoitEtat(o.e, vers); const f = {id: '*', k: 'ter', e: o.e, x, z, y: 0, a: 0}, p = this.peutCreer(cle, f); if (p !== true) return p; if (vers?.l) { this.entreLigue(vers.l, 'ter', o.e); return null; } const n = this.nouveau('ter', x, z, {e: o.e}); this.pose(n.id, x, z, 0); return null;       // la ligne garde le sien : on en a pris un autre
  }
  /** 14.1 : une force est mobilisée quand elle sort de son domaine ; batailles et sièges le font aussi. */
  mobilise(o) { if (o?.k !== 'arm' && o?.k !== 'flo') return; const e = this.e, c = `${o.d}:${o.k === 'arm' ? 'a' : 'f'}${o.i}`; if (e.mob[c] || !T.surCarte(o.x, o.z)) return; const v = o.v && this.registre()[o.v]; if (!v || e.dom[v.e] !== o.d) { e.mob[c] = 1; this.meta('mob'); } }
  /** 14.2 : un tiers de la capacité terrestre, arrondi au supérieur, sans la dépasser ; les navires du chantier rejoignent une flotte. */
  renforts(d, c) {
    const e = this.e, r = this.ligneDyn(d), B = this.bilan()[d]; if (r < 0 || !B) return 'Cette dynastie n’a plus de cité.'; if (e.etape !== 7) return 'Les renforts arrivent à la septième étape.'; if (e.renf[d]) return 'Ces renforts sont déjà arrivés.'; const i = c.i === 2 ? 2 : 1, k = c.k === 2 ? 2 : 1, a = this.valeur(r, 'a1') + this.valeur(r, 'a2'), n = Math.max(0, Math.min(Math.ceil(B.p / 3), B.p - a)), nav = e.chantier[d] || 0;
    if (n && !this.garnisons(d, 'arm').length) return 'Aucune cité libre pour recevoir ces renforts.'; if (n) { this.ajoute(r, 'a' + i, n); this.remetPion(d, 'arm', i); } let perdus = 0; if (nav) { if (this.garnisons(d, 'flo').length) { this.ajoute(r, 'f' + k, nav); this.remetPion(d, 'flo', k); } else perdus = nav; delete e.chantier[d]; this.meta('chantier'); }
    e.renf[d] = 1; this.meta('renf'); this.note(`Renforts, ${this.nomDyn(d)} : ${sing(n, 'soldat')} pour l'armée ${i === 2 ? 'II' : 'I'}` + (nav && !perdus ? `, ${sing(nav, 'navire')} pour la flotte ${k === 2 ? 'II' : 'I'}` : perdus ? `, ${sing(perdus, 'navire')} perdus faute de port` : '') + '.'); return null;
  }
  /** Combien d'alliances cette dynastie peut entretenir : deux, trois pour les Capétiens, deux de plus pour l'empereur. */
  maxAllies(d) { return maxAllies(d, this.dynEmpereur()); }
  /** 11.2 : un État non-joueur accepte une alliance sur 3 ou plus ; chaque tranche de 3 or offerte ajoute 1. */
  demandeAlliance(d, c, qui) {
    const e = this.e, n = nomEtat(c.e), r = this.ligneDyn(d); if (!Object.values(this.registre()).some(v => v.e === n)) return 'Cet État ne possède aucune cité.'; if (JAMAIS_ALLIES.has(n)) return 'La Chine, les Timourides et les Moghols ne s’allient jamais (livret 11.2).'; if (e.dom[n] && this.joueurDe(e.dom[n])) return 'Cet État dépend d’une dynastie de joueur : c’est elle qu’il faut convaincre.'; if (e.dem[n]) return 'Cet État a déjà répondu à une demande cette décennie.';
    const A = [...this.dansCase(r, 'al', 'pos'), ...this.dansCase(r, 'al', 'ter')]; if (A.some(o => o.e === n)) return 'Vous êtes déjà alliés.'; let l = null; for (let i = 0; i < this.maxAllies(d) && !l; i++) { const q = T.loge(r, 'al', i); if (!A.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 8)) l = q; } if (!l) return 'Toutes tes alliances sont prises : romps-en une d’abord.';
    if (e.etape === 0) { this.nouveau('ter', l.x, l.z, {e: n}); return null; } const v = Math.max(0, Math.min(99, c.or | 0)); if (v) { const p = this.paie(d, v, `présents à l’État ${n}`, qui); if (p) return p; } const de = d6(), b = Math.floor(v / 3), ok = de + b >= 3; this.montreDes([de]); e.dem[n] = 1; this.meta('dem'); if (ok) this.nouveau('ter', l.x, l.z, {e: n}); this.note(`${this.nomDyn(d)}, demande d'alliance à l'État ${n} : ${de}${b ? ' ' + signe(b) : ''}. ${ok ? 'Il accepte.' : 'Il refuse.'}`, '', 'd'); return null;
  }
  peutCreer(cle, f) {
    if (this.estMJ(cle)) return true; const d = this.dynDe(cle); if (!d) return 'Choisis d’abord une dynastie.'; const e = this.e, q = T.caseSuivi(f.x, f.z), mien = q && e.lignes[q.r] === d;
    if (f.k === 'ter' && q && (q.k === 'suz' || q.k === 'dep')) return mien ? e.droits.dom ? true : 'Le maître du jeu garde la main sur les domaines.' : 'Cette ligne n’est pas la tienne.';
    if (q?.l) return f.k === 'pos' && f.d === d ? e.ligue === 1 || e.ligue === 2 ? true : 'Les ligues ne sont pas ouvertes (livret 8.4).' : 'Seul le maître du jeu y place les autres.';
    if (f.k === 'pos' || f.k === 'ter') { if (f.k === 'pos' ? f.d === d : e.dom[f.e] === d) return peutBouger(e, cle, f); if (mien && (q.k === 'al' || q.k === 'ri')) return true; return 'Tu ne peux poser le marqueur d’un autre que sur tes cases d’alliance ou de rivalité.'; }
    if (f.k === 'arm' || f.k === 'flo') return f.d === d ? peutBouger(e, cle, f) : 'Ce pion n’est pas à ta dynastie.';
    if (COMMUNS.has(f.k)) return e.droits.communs || f.k === 'feuille' ? true : 'Le maître du jeu garde la main sur la réserve.'; return 'Seul le maître du jeu prend cette pièce.';
  }
  commandeMJ(c, qui) {
    const e = this.e, O = e.objets, piece = i => typeof i === 'string' && Object.hasOwn(O, i) ? O[i] : undefined;
    switch (c.f) {
      case 'suivant': return this.suivant(); case 'precedent': return this.precedent();
      case 'finCampagnes': if (e.etape === 5) this.entre(6); return null;
      case 'etape': { const n = Math.max(0, Math.min(8, c.n | 0)); this.entre(n); return null; }
      case 'ordre': { const L = (Array.isArray(c.l) ? c.l : []).filter(d => typeof d === 'string' && this.joueurDe(d)); e.tour.ordre = [...new Set([...L, ...this.assis()])]; e.tour.i = Math.min(e.tour.i, Math.max(0, e.tour.ordre.length - 1)); this.meta('tour'); return null; }
      case 'tour': { const i = e.tour.ordre.indexOf(c.d); if (i >= 0) { e.tour.i = i; e.tour.act = 1; this.meta('tour'); } return null; }
      case 'succ': if (c.e) return this.succEtat(String(c.e).slice(0, 40)); delete e.succ[c.d]; this.meta('succ'); return c.efface ? null : this.succession(c.d);
      case 'seance': e.tirage = {}; e.seance = 1; this.meta('tirage', 'seance'); this.note('Nouvelle séance : chacun relance deux dés pour l’ordre du jeu (livret 5.4).', '', 'e'); return null;
      case 'percevoir': if (e.etape !== 3) return 'Les revenus se perçoivent à la troisième étape de la décennie.'; for (const q of this.assis()) if (!e.percu[q] && q !== DY.sefevides) this.percevoir(q); return null;
      case 'droits': for (const k of ['communs', 'tour', 'dom']) if (c.d && k in Object(c.d)) e.droits[k] = c.d[k] ? 1 : 0; this.meta('droits'); return null;
      case 'auto': e.auto = c.v ? 1 : 0; this.meta('auto'); return null;
      case 'domaine': { const n = nomEtat(c.e); if (c.d && !this.dyn[c.d]) return 'Dynastie inconnue.'; return n ? this.rattache(n, c.d || '') : null; }
      case 'proclame': return this.proclame(c);
      case 'ligne': { if (!this.dyn[c.d]) return 'Dynastie inconnue.'; const r = this.ligneDyn(c.d); if (c.non) { if (r < 0) return null; if (this.joueurDe(c.d)) return 'Un joueur dirige cette dynastie.'; if (this.bilan()[c.d]) return 'Cette dynastie possède encore des États : rattache-les d’abord ailleurs.'; this.videLigne(c.d); for (const o of Object.values(O)) if (T.caseSuivi(o.x, o.z)?.r === r) this.retire(o.id); e.lignes[r] = null; this.meta('lignes'); return null; } return this.ajouteLigne(c.d) < 0 ? 'Dynastie inconnue.' : null; }
      case 'vide': if (this.dyn[c.d]) this.videLigne(c.d); return null;
      case 'vassal': { if (!this.dyn[c.d] || c.a && !this.dyn[c.a]) return 'Dynastie inconnue.'; if (c.a) { if (c.a === c.d || e.vas[c.a] || Object.values(e.vas).includes(c.d)) return 'Une vassale n’a qu’un maître, et ne peut avoir de vassale elle-même (livret 13.5).'; e.vas[c.d] = c.a; this.note(`Les ${this.nomDyn(c.d)} deviennent vassaux des ${this.nomDyn(c.a)}.`, '', 'e'); } else { delete e.vas[c.d]; this.note(`Les ${this.nomDyn(c.d)} retrouvent leur liberté.`, '', 'e'); } this.meta('vas'); return null; }
      case 'distribue': return this.distribue();
      case 'revele': return this.revele(c.id);
      case 'carte': { const o = this.objets('carte').find(x => x.c === c.id); if (o) this.retire(o.id); e.cartes.fermees = [...new Set([...e.cartes.fermees, c.id])]; this.meta('cartes'); return null; }
      case 'range': { const L = this.echues(); if (!L.length) return 'Aucune carte n’est arrivée à échéance.'; for (const o of L) { this.retire(o.id); e.cartes.fermees.push(o.c); } this.meta('cartes'); this.note(`${sing(L.length, 'carte')} ${L.length > 1 ? 'échues rangées' : 'échue rangée'}.`, '', 'e'); return null; }
      case 'verrou': { const o = piece(c.id); if (o && !geree(e, o)) { if (o.l) delete o.l; else o.l = 1; this.maj(o); } return null; }
      case 'confie': { const o = piece(c.id); if (o?.k === 'gris') { if (c.d && this.dyn[c.d]) o.pr = c.d; else delete o.pr; this.maj(o); } return null; }
      case 'nomme': { const o = piece(c.id); if (o?.k === 'gris') { o.e = nomEtat(c.e); if (c.n != null) o.n = Math.max(0, Math.min(999, c.n | 0)); this.maj(o); } return null; }
      case 'revolte': { const p = this.lieu[c.v], n = Math.max(1, Math.min(99, c.n | 0)); if (!p) return 'Choisis une cité.'; if (this.objets('gris').some(o => o.rc === c.v)) return 'Cette cité est déjà en révolte.'; this.posePres('gris', c.v, {e: REVOLTE, n, rc: c.v, q: e.dec}); this.note(`Révolte de force ${n} : ${p.c.n}. La cité ne rapporte plus rien (livret 9.3).`, '', 'e'); return null; }
      case 'troupe': { const n = nomEtat(c.e), P = this.puissanceEtat(n); if (!P.p) return 'Cet État ne possède aucune cité.'; const R = this.registre(), v = Object.entries(R).filter(([, q]) => q.e === n && !q.occ).sort((a, b) => b[1].lv - a[1].lv)[0]?.[0]; if (!v) return 'Toutes les cités de cet État sont occupées.'; const p = this.lieu[v]; this.posePres('gris', v, {e: n, n: P.p, ...(c.d && this.dyn[c.d] ? {pr: c.d} : {})}); this.note(`Troupes de l'État ${n} : ${sing(P.p, 'soldat')}, ${p.c.n}${P.nav ? ` ; ${sing(P.nav, 'navire')} dans ses ports` : ''}.`, '', 'e'); return null; }
      case 'valide': { const o = piece(c.id); if (o?.k === 'feuille') { if (o.vu) delete o.vu; else { o.vu = e.dec; this.note('Le maître du jeu valide une feuille signée.', '', 'e'); } this.maj(o); } return null; }
      case 'ligue': { const n = Math.max(0, Math.min(3, c.n | 0)); if (n === 3 || n === 0) for (const [k] of T.LIGUES) for (const o of this.membres(k)) this.retire(o.id); e.ligue = n; this.meta('ligue'); this.note(['Les ligues sont refermées.', 'Les deux ligues sont ouvertes (livret 8.4).', 'La guerre de Trente Ans commence (livret 8.5).', 'Les ligues sont dissoutes.'][n], '', 'e'); return null; }
      case 'ligueDes': return this.sortLigues();
      case 'annule': return this.annule();
      case 'joueur': { const J = Object.hasOwn(e.joueurs, String(c.cle)) ? e.joueurs[c.cle] : null; if (!J) return null; if (c.quitte) { this.libere(c.cle); delete e.joueurs[c.cle]; this.note(`${J.p} quitte la table.`); } if (Number.isInteger(c.s) && c.s >= 0) { const a = Object.values(e.joueurs).find(x => x.s === c.s); if (a) a.s = J.s; J.s = c.s; } this.meta('joueurs'); return null; }
      case 'nom': e.nom = String(c.nom || '').trim().slice(0, 60) || e.nom; this.meta('nom'); return null;
      case 'regles': if (MODES[c.mode]) e.mode = c.mode; if (c.seuil) e.seuil = Math.max(1, c.seuil | 0); if (c.fin != null) e.fin = Math.max(e.age, Math.min(3, c.fin | 0)); this.meta('mode', 'seuil', 'fin'); return null;
    } return 'Commande inconnue.';
  }
  /** 8.5 : les États non-joueurs dont la moitié des cités au moins sont au Saint-Empire. */
  etatsEmpire(R = this.registre()) { const e = this.e, S = {}; for (const v of Object.values(R)) { const s = S[v.e] ||= [0, 0]; s[1]++; if (v.se) s[0]++; } return Object.keys(S).filter(n => S[n][0] && S[n][0] * 2 >= S[n][1] && !(e.dom[n] && this.joueurDe(e.dom[n]))).sort((a, b) => a.localeCompare(b, 'fr')); }
  /** Un dé pour chacun ; ses alliances le font pencher d'un point. */
  sortLigues() {
    const e = this.e; if (e.ligue !== 1 && e.ligue !== 2) return 'Les ligues ne sont pas ouvertes.'; const S = this.etatsEmpire(), M = {cat: this.ligue('cat'), pro: this.ligue('pro')}, emp = this.empereur()?.e, V = {cat: [], pro: []};
    const allie = (n, k) => M[k].dyns.some(d => { const r = this.ligneDyn(d); return r >= 0 && this.dansCase(r, 'al', 'ter').some(o => o.e === n); }); for (const n of S) { if (M.cat.etats.includes(n) || M.pro.etats.includes(n)) continue; const v = d6() - (allie(n, 'cat') ? 1 : 0) + (allie(n, 'pro') ? 1 : 0), k = n === emp || v <= 3 ? 'cat' : 'pro'; V[k].push(n); }
    if (!V.cat.length && !V.pro.length) return 'Tous les États non-joueurs de l’Empire ont déjà un camp.'; for (const k of ['cat', 'pro']) for (const n of V[k]) this.entreLigue(k, 'ter', n); for (const [k, t] of T.LIGUES) if (V[k].length) this.note(`${t}, au sort des dés : ${V[k].join(', ')}.`, '', 'd'); return null;
  }

  /* ---------- parties enregistrées par la première version de la table ---------- */
  migre() {
    const e = this.e; if ((e.v || 1) >= 2) return; const O = e.objets, col = [], A = {x: 224, z: -78, w: 0, h: 0, z1: -51, pas: 25.6}; let cx = A.x + 9; for (const [k, w] of [['dyn', 18], ['p', 58], ['r', 46], ['t', 62], ['a1', 38], ['a2', 38], ['f1', 38], ['f2', 38], ['al', 64], ['ri', 33]]) { col.push({k, x: cx, w}); cx += w + 3; } A.w = cx - 3 + 9 - A.x; A.h = 27 + 13 * 25.6 + 9;
    const vieille = o => { if (o.x < A.x || o.x > A.x + A.w || o.z < A.z || o.z > A.z + A.h) return null; const r = Math.min(12, Math.max(0, Math.floor((o.z - A.z1) / A.pas))), c = col.find(q => o.x >= q.x - 1.5 && o.x <= q.x + q.w + 1.5); return {r, k: c?.k || '', x0: c?.x || 0}; }, L = (e.lignes || []).slice(), S = L.map(() => ({t: 0, a1: 0, a2: 0, f1: 0, f2: 0, al: [], ri: []}));
    for (const o of Object.values(O)) { const q = T.surCarte(o.x, o.z) ? null : vieille(o); if (q) { const s = S[q.r]; if (s && VAL[o.k] && q.k in s && !Array.isArray(s[q.k])) s[q.k] += VAL[o.k]; if (s && (q.k === 'al' || q.k === 'ri') && (o.k === 'pos' || o.k === 'ter')) s[q.k].push({k: o.k, d: o.d, e: o.e}); if (!['arm', 'flo', 'feuille', 'gris'].includes(o.k)) delete O[o.id]; } if (o.k === 'dec') { delete o.d; delete o.q; } if (o.k === 'carte') delete O[o.id]; if (o.k === 'gris') o.n ??= 0; }
    const M = {Alger: 'Tlemcen', Athènes: 'Byzance', Astrakhan: "Horde d'Or", Banjar: 'Majapahit', Bologne: 'Papauté', Hanovre: 'Brunswick', Théodoro: 'Crimée', Theodoro: 'Crimée'}; for (const o of Object.values(O)) if (o.k === 'ter' || o.k === 'gris') { if (o.e === 'Gowa' || o.e === 'Cebu') { delete O[o.id]; continue; } if (M[o.e]) o.e = M[o.e]; } for (const n of [...Object.keys(M), 'Gowa', 'Cebu']) delete e.dom[n];
    e.v = 2; e.auto = 1; e.lignes = Array(T.LIGNES).fill(null); e.ligue = e.dec < 1515 ? 0 : e.dec < 1645 ? 1 : 3; e.cartes = {tirees: [], fermees: []}; e.con = {}; const V = this.piles(); for (const {c} of this.repere) if (V[c.id].ter.length || V[c.id].dec.length || c.ex && c.ex < e.dec) e.con[c.id] = 1;
    const B = this.bilan(); for (const d of this.D.dyns) if (B[d.id] || L.includes(d.id)) this.ajouteLigne(d.id); L.forEach((d, r) => { if (!d) return; const n = this.ligneDyn(d), s = S[r]; if (n < 0) return; for (const k of ['t', 'a1', 'a2', 'f1', 'f2']) this.regle(n, k, s[k]); for (const k of ['al', 'ri']) s[k].slice(0, k === 'al' ? 5 : 2).forEach((q, i) => { const l = T.loge(n, k, i); if (q.k === 'pos' || !M[q.e] && q.e !== 'Gowa' && q.e !== 'Cebu') this.nouveau(q.k, l.x, l.z, q.d ? {d: q.d} : {e: q.e}); }); e.depart[d] ??= B[d]?.p || 0; });
    let k = 0; for (const o of Object.values(O)) if (o.k === 'feuille' && T.sol(o.x, o.z) === T.SUIVI.sol) { const q = T.TRAITES[1]; o.x = q.x + 60 + (k % 4) * 118; o.z = q.z + 84 + (k >> 2) * 160; o.y = 0; k++; }
  }
}
/** Un dictionnaire sans prototype : une clé venue d'un écran ne peut rien y trouver d'inattendu. */
const dico = L => Object.assign(Object.create(null), Object.fromEntries(L)), nomEtat = s => { const n = typeof s === 'string' ? s.trim().slice(0, 40) : ''; return n.startsWith('__') ? '' : n; };
const vusDans = (L, p) => L.some(q => q.id === p.id), AUTO = 'Puissance et revenu se calculent tout seuls, d’après la carte.';

/* ---------- lectures et règles d'accès, communes à l'arbitre et aux écrans ---------- */
export const assis = e => e.lignes.filter(d => d && Object.values(e.joueurs).some(j => j.d === d));
export const maxAllies = (d, empereur) => (d === 'valois' ? 3 : 2) + (empereur === d ? 2 : 0);
export function ligueDe(e, k) { const L = Object.values(e.objets).filter(o => (o.k === 'pos' || o.k === 'ter') && T.caseSuivi(o.x, o.z)?.l === k); return {dyns: L.filter(o => o.k === 'pos').map(o => o.d), etats: L.filter(o => o.k === 'ter').map(o => o.e)}; }
export function classement(e, B) { return assis(e).map(d => { const p = B[d]?.p || 0; return [d, e.mode === 'cumul' ? e.cumul[d] || 0 : e.mode === 'ascension' ? Math.round(100 * p / Math.max(8, e.depart[d] || 0)) / 100 : p, p]; }).sort((a, b) => b[1] - a[1] || b[2] - a[2]); }
export function dynProprietaire(e, o) {
  if (o.k === 'pos' || o.k === 'arm' || o.k === 'flo' || o.k === 'carte') return o.d || ''; if (o.k === 'ter') return e.dom[o.e] || ''; if (o.k === 'gris') return o.pr || ''; if (o.k === 'jou') return e.joueurs[o.cl]?.d || ''; return null;
}
/** Les pièces du plateau de suivi que la table tient elle-même à jour. */
export function geree(e, o) { const q = T.caseSuivi(o.x, o.z); if (!q) return ''; if (o.k === 'ter' && (q.k === 'suz' || q.k === 'dep')) return 'etat'; if ((o.k === 'pos' || o.k === 'ter') && q.l) return 'ligue'; if (o.k === 'jou') return 'joueur'; if (o.k === 'pos' && q.k === 'dyn') return 'dyn'; return VAL[o.k] && e.auto && (q.k === 'p' || q.k === 'r') ? 'auto' : ''; }
/** Une carte face cachée n'est lisible que par le joueur de sa dynastie. */
export const lisible = (e, cle, o) => !!(o.f || o.d && e.joueurs[cle]?.d === o.d);
/** true, ou la raison du refus. */
export function peutToucher(e, cle, o) {
  const mj = cle === CLE_MJ, g = geree(e, o); if (g === 'dyn') return 'Ce disque marque la ligne de la dynastie.'; if (g === 'auto') return AUTO; if (o.l) return mj ? 'Cette pièce est verrouillée : clic droit pour la libérer.' : 'Cette pièce est verrouillée.'; if (mj) return true;
  const d = e.joueurs[cle]?.d; if (!e.joueurs[cle]) return 'Entre d’abord dans cette partie.'; if (o.k === 'jou') return o.cl !== cle ? 'Ce pion est à un autre joueur.' : e.etape > 0 ? 'La partie est lancée : le maître du jeu seul déplace les pions de joueur.' : true; if (!d) return 'Pose d’abord ton pion à gauche d’une dynastie, sur le plateau de suivi.';
  const q = T.caseSuivi(o.x, o.z); if (g === 'ligue') return o.k === 'pos' && o.d === d ? true : 'Seul le maître du jeu déplace ce marqueur.'; if (g === 'etat') return e.lignes[q.r] === d ? e.droits.dom ? true : 'Le maître du jeu garde la main sur les domaines.' : 'Cette ligne du plateau de suivi est celle d’une autre dynastie.';
  if (q && q.r >= 0 && e.lignes[q.r] && o.k !== 'arm' && o.k !== 'flo') return e.lignes[q.r] === d ? true : 'Cette ligne du plateau de suivi est celle d’une autre dynastie.';
  if (o.k === 'carte') return o.d === d ? true : o.d ? 'Cette carte est à une autre dynastie.' : 'Seul le maître du jeu touche aux cartes communes.'; if (o.k === 'cal') return 'Seul le maître du jeu avance le calendrier.'; if (o.k === 'se' || o.k === 'el' || o.k === 'emp') return 'Seul le maître du jeu déplace les marqueurs impériaux.'; if (o.k === 'dec') return 'Les marqueurs de découverte se posent tout seuls ; le maître du jeu peut les déplacer.';
  if (COMMUNS.has(o.k)) { if (o.k === 'feuille' && o.vu) return 'Cette feuille est validée : seul le maître du jeu la déplace.'; return e.droits.communs || o.k === 'de' || o.k === 'feuille' ? true : 'Le maître du jeu garde la main sur les pièces communes.'; }
  const p = dynProprietaire(e, o); if (p !== d) { const n = p && Object.values(e.joueurs).some(x => x.d === p); return n ? 'Ce pion est à un autre joueur.' : 'Pion non-joueur : seul le maître du jeu y touche.'; } return peutBouger(e, cle, o);
}
/* Pendant les tours d'action, seul le joueur dont c'est le tour déplace ses pions sur la carte. */
export function peutBouger(e, cle, o) {
  if (e.etape === 4 && e.droits.tour) { const a = e.tour.ordre[e.tour.i], d = e.joueurs[cle]?.d; if (a && a !== d) return 'Ce n’est pas ton tour d’action.'; } return true;
}
export function destination(e, cle, o, x, z) {
  const q = T.caseSuivi(x, z); if (o.k === 'jou') return q && q.r >= 0 && !e.lignes[q.r] ? 'Cette ligne n’a pas de dynastie.' : true;
  if (q && q.r >= 0) { if (q.k === 'jou' || q.k === 'dyn') return 'Cette colonne attend les pions de joueur.'; if (VAL[o.k] && e.auto && (q.k === 'p' || q.k === 'r')) return AUTO; if (o.k === 'pos' && (q.k === 'suz' || q.k === 'dep')) return 'Cette colonne reçoit les marqueurs territoriaux de la dynastie.'; }
  if (cle === CLE_MJ) return true; const d = e.joueurs[cle]?.d; if (o.k === 'ter' && q && (q.k === 'suz' || q.k === 'dep')) return e.lignes[q.r] !== d ? 'Cette ligne n’est pas la tienne.' : e.droits.dom ? true : 'Le maître du jeu garde la main sur les domaines.'; if (q?.l && (o.k === 'pos' || o.k === 'ter')) return o.k === 'pos' && o.d === d ? e.ligue === 1 || e.ligue === 2 ? true : 'Les ligues ne sont pas ouvertes (livret 8.4).' : 'Seul le maître du jeu y place les autres.';
  if ((o.k === 'pos' || o.k === 'ter') && dynProprietaire(e, o) !== d) { if (!(q && e.lignes[q.r] === d)) return 'Ce marqueur ne peut servir qu’à tes alliances et rivalités.'; } return true;
}
