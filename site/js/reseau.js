/* Trois façons de se réunir autour de la table : dans la page partagée sur claude.ai, sur un serveur Dynasty, ou seul dans ce navigateur. */
import {Hote, blocDe, resumeDe, NB} from './hote.js';
import {signe, publique} from './identite.js';
import {CLE_MJ, cleDe} from './moteur.js';

const attendre = ms => new Promise(r => setTimeout(r, ms)), auPlus = (p, ms) => Promise.race([p, attendre(ms).then(() => null)]);
const idDoc = c => c.replace(/[^a-z0-9]/g, x => '~' + x.codePointAt(0).toString(16) + '.');
/** Une horloge d'une seconde dans un fil à part : elle continue quand l'onglet est caché. */
function horloge(f) { try { const u = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000)'], {type: 'text/javascript'})), w = new Worker(u); w.onmessage = f; w.onerror = () => { w.terminate(); setInterval(f, 1000); }; } catch { setInterval(f, 1000); } }
const octets = x => new Blob([x]).size, copie = x => JSON.parse(JSON.stringify(x));

/* Base commune : la liste des parties, la copie locale de celle qu'on regarde, la file des commandes, les avis de l'arbitre. */
class Lien {
  constructor() { this.f = {}; this.e = null; this.pid = null; this.parties = []; this.vuO = {}; this.file = []; this.n = 0; this.pairs = new Map(); this.qui = new Map(); this.ou = new Map(); this.moi = null; this.etatHote = 'attente'; this.moiCourt = Math.random().toString(36).slice(2, 7); }
  sur(t, f) { (this.f[t] ||= []).push(f); return this; }
  dit(t, ...a) { for (const f of this.f[t] || []) f(...a); }
  /** Remplace toute la table affichée. */
  pose(e) { const av = this.e; this.e = copie(e); this.vuO = {}; this.seq = e.seq || 0; this.dit('etat', this.e, av); }
  liste2(l) { this.parties = l; this.dit('parties', l); }
  /** Applique un changement partiel de la partie affichée. */
  applique(d) {
    if (d.p && d.p !== this.pid) return; if (d.fin) return this.disparait(); if (d.tout) { if (d.e) this.pose(d.e); return; } if (!this.e) return; const O = {};
    if (d.o) for (const [id, o] of Object.entries(d.o)) { this.vuO[id] = d.s; if (o) this.e.objets[id] = O[id] = o; else { delete this.e.objets[id]; O[id] = 0; } }
    if (d.m) Object.assign(this.e, d.m); if (d.j) this.e.journal = [...(this.e.journal || []), ...d.j].slice(-120); this.seq = Math.max(this.seq || 0, d.s); this.dit('maj', {o: O, m: d.m || null, j: d.j || null});
  }
  disparait() { this.pid = this.dedans = this.e = null; this.dit('disparue'); }
  /** Promesse : null si la commande est acceptée, sinon la raison du refus. */
  commande(c) { return new Promise(ok => { if (this.etatHote !== 'pret') return ok(this.genre === 'serveur' ? 'La connexion au serveur est coupée : elle reprend d’elle-même.' : 'Le maître du jeu n’est pas à la table : la partie attend son retour.'); this.file.push([++this.n, c, ok, this.pid]); this.envoie(); }); }
  acquitte(n, m) { const i = this.file.findIndex(q => q[0] === n); if (i >= 0) this.file.splice(i, 1)[0][2](m || null); }
  abandonne(m) { for (const q of this.file.splice(0)) q[2](m); }
  avisRecu(a) {
    if (a.n) this.acquitte(a.n, a.m); if (a.ok) { if (this.identite) this.identite.neuf = false; const deja = this.moi?.cle === a.ok; this.moi = {cle: a.ok, p: a.p}; if (deja && this.dedans) this.commande({o: 'entre', id: this.dedans}); this.dit('connecte', this.moi); }
    if (a.ko) { this.identite = null; this.dit('refus', a.ko, !!a.x); } if (a.liste) { this.sauv?.(a.liste); this.sauv = null; }
  }
  /** g : graine tirée du mot de passe ; code : demandé par un serveur distant pour créer le compte du maître du jeu. */
  connecter(pseudo, g, neuf, code) { this.identite = {pseudo, g, neuf, code}; return this.presente(); }
  lettre(pair, nonce) { const {pseudo, g, neuf, code} = this.identite, cle = cleDe(pseudo); return {p: pseudo, k: publique(g), n: nonce, i: neuf ? 1 : 0, g: signe(g, cle, pair, nonce, neuf), ...(code ? {c: code} : {})}; }
  deconnecter() { this.identite = null; this.moi = null; this.dedans = null; }
  /** Prendre place dans une partie. Renvoie null, ou la raison du refus. */
  async entrer(id) { const r = await this.commande({o: 'entre', id}); if (r) return r; this.dedans = id; return this.voir(id); }
  /** Revenir au menu ; la place et la dynastie restent gardées. */
  async sortir() { this.dedans = null; this.pid = null; this.e = null; this.presence({c: null, t: null}); if (this.moi && this.etatHote === 'pret') await this.commande({o: 'sort'}); }
  sauvegardes() { return auPlus(new Promise(ok => { this.sauv = ok; this.commande({o: 'mj', f: 'liste'}).then(r => r && ok(null)); }), 12000); }
  presence() {}
  /** Les comptes connectés : à cette partie, ou partout. */
  presents(id = this.pid) { return new Set([...this.qui].filter(([p]) => !id || this.ou.get(p) === id).map(q => q[1])); }
  notePairs(L) { this.qui = new Map(L.map(q => [q[0], q[1]])); this.ou = new Map(L.map(q => [q[0], q[2] || null])); this.dit('pairs'); }
}

/* ---------- seul dans ce navigateur : une table d'essai ---------- */
class StockLocal {
  constructor(k = 'dynasty-table') { this.k = k; this.mem = {}; }
  get(c) { if (c in this.mem) return this.mem[c]; try { return JSON.parse(localStorage.getItem(this.k + ':' + c)); } catch { return null; } }
  set(c, v) { this.mem[c] = v; try { v == null ? localStorage.removeItem(this.k + ':' + c) : localStorage.setItem(this.k + ':' + c, JSON.stringify(v)); } catch { /* stockage refusé ou plein : la partie vit le temps de la visite */ } }
  async lireParties() { const L = (this.get('parties') || []).map(id => this.get('t:' + id)).filter(Boolean), v = this.get('etat'); if (v?.id && !L.some(e => e.id === v.id)) L.push({...v, ancien: 1}); return L; }
  async ecrireEtat(id, e) { this.set('t:' + id, copie(e)); const L = this.get('parties') || []; if (!L.includes(id)) this.set('parties', [...L, id]); }
  async effacePartie(id) { this.set('t:' + id, null); this.set('parties', (this.get('parties') || []).filter(x => x !== id)); } async effaceAncien() { this.set('etat', null); }
  async lireCompte(c) { return (this.get('comptes') || {})[c] || null; } async ecrireCompte(c, v) { this.set('comptes', {...(this.get('comptes') || {}), [c]: v}); }
  async listeSauvegardes() { return this.get('sauvegardes') || []; } async ecrireSauvegarde(id, m, e) { this.set('s:' + id, copie(e)); this.set('sauvegardes', [...(this.get('sauvegardes') || []), {id, ...m}]); }
  async lireSauvegarde(id) { return this.get('s:' + id); } async effaceSauvegarde(id) { this.set('s:' + id, null); this.set('sauvegardes', (this.get('sauvegardes') || []).filter(s => s.id !== id)); }
}
export class LienLocal extends Lien {
  constructor(D, index) { super(); this.D = D; this.index = index; this.genre = 'local'; }
  async ouvre() {
    this.h = new Hote({D: this.D, index: this.index, stock: new StockLocal(), diffuse: (id, d) => this.applique(d), avis: (p, a) => this.avisRecu(a), catalogue: l => this.liste2(l), proprietaire: async () => true}); this.h.presents = () => this.notePairs([...this.h.sessions].map(([p, s]) => [p, s.cle, s.id]));
    await this.h.ouvre(); this.liste2(this.h.resume()); this.etatHote = 'pret'; this.dit('hote', 'pret'); return this;
  }
  async voir(id) { const m = this.h.partie(id); if (!m) return 'Cette partie n’existe plus.'; this.pid = id; this.pose(m.e); return null; }
  presente() { return this.h.recoit('moi', {s: this.lettre('moi', this.h.nonce)}); } envoie() { this.h.recoit('moi', {q: this.file.map(q => [q[0], q[1], q[3]])}); }
  deconnecter() { super.deconnecter(); this.h.quitte('moi'); this.n = 0; }
  async compteMJ() { return !!(await this.h.stock.lireCompte(CLE_MJ))?.pk; } async effaceMJ() { await this.h.stock.ecrireCompte(CLE_MJ, {p: 'Mxgistral', pk: ''}); }
}

/* ---------- serveur Dynasty ---------- */
export class LienServeur extends Lien {
  constructor(url) { super(); this.url = url; this.genre = 'serveur'; this.pres = {}; }
  ouvre() { setInterval(() => this.dire({b: 1}), 240000); return new Promise(ok => { this.pret = ok; this.branche(); }); }          // un signe de vie, pour les hébergeurs qui endorment un serveur silencieux
  branche() {
    const w = this.ws = new WebSocket(this.url);
    w.onmessage = ({data}) => {
      const m = JSON.parse(data);
      if (m.t === 'bonjour') { this.pair = m.pair; this.nonce = m.nonce; this.pasDeMJ = !m.mj; this.surPlace = m.local; this.essai = 0; this.liste2(m.l); this.etatHote = 'pret'; if (this.pid) this.dire({v: this.pid}); this.dit('hote', 'pret'); this.pret?.(this); this.pret = null; if (this.identite) { this.identite.neuf = false; this.presente(); } }
      else if (m.t === 'maj') this.applique(m.d); else if (m.t === 'avis') this.avisRecu(m.a); else if (m.t === 'parties') this.liste2(m.l);
      else if (m.t === 'etat') { if (m.p === this.pid) { if (m.e) this.pose(m.e); else this.disparait(); } this.vu?.(m.e ? null : 'Cette partie n’existe plus.'); this.vu = null; }
      else if (m.t === 'pairs') { this.pairs = new Map(m.l.filter(p => p.pair !== this.pair).map(p => [p.pair, p])); this.notePairs(m.l.filter(p => p.cle).map(p => [p.pair, p.cle, p.id])); }
      else if (m.t === 'adresses') { this.adresses = m.l; this.dit('adresses'); }
      else if (m.t === 'p') { const p = {...(this.pairs.get(m.pair) || {pair: m.pair}), ...m.p}; if (m.pair !== this.pair) { this.pairs.set(m.pair, p); this.dit('geste', p); } }
    };
    w.onclose = () => { if (this.etatHote !== 'perdu') { this.etatHote = 'perdu'; this.dit('hote', 'perdu'); this.abandonne('La connexion au serveur est coupée.'); } this.essai = (this.essai || 0) + 1; setTimeout(() => this.branche(), Math.min(8000, 500 * 2 ** Math.min(4, this.essai))); }; w.onerror = () => w.close();
  }
  dire(o) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(o)); }
  voir(id) { this.pid = id; return auPlus(new Promise(ok => { this.vu = ok; this.dire({v: id}); }), 15000).then(r => r ?? null); }
  presente() { this.dire({s: this.lettre(this.pair, this.nonce)}); } envoie() { const L = this.file.filter(q => !q[4]); for (const q of L) { q[4] = 1; this.dire({q: [[q[0], q[1], q[3]]]}); } }
  presence(p) { Object.assign(this.pres, p); if (this.att) return; this.att = setTimeout(() => { this.att = 0; this.dire({p: this.pres}); this.pres = {}; }, 45); }
  deconnecter() { super.deconnecter(); this.dire({fin: 1}); }
  async sortir() { await super.sortir(); this.dire({v: null}); }
  async compteMJ() { return !this.pasDeMJ; }
}

/* ---------- page partagée sur claude.ai : la fenêtre du maître du jeu arbitre, les autres lui parlent par leur présence ---------- */
class StockDb {
  constructor(db) { this.db = db; this.bs = {}; }
  async lireParties() {
    const [T, B] = await Promise.all([this.db.collection('table').get(), this.db.collection('blocs').get()]), L = [], blocs = {}; for (const d of B.docs) { const v = d.data(), id = v.p || 'etat'; (blocs[id] ||= []).push([d.id, v]); } this.vieux = [];
    for (const d of T.docs) { const e = copie(d.data()), id = d.id, M = blocs[id] || []; e.objets = {}; for (const [, v] of M) Object.assign(e.objets, JSON.parse(v.o || '{}')); e.seq = Math.max(e.seq || 0, ...M.map(([, v]) => v.s || 0)); if (id !== 'etat') this.bs[id] = {...(e.bs || {})}; delete e.bs; delete e.blocs; if (id === 'etat') { this.vieux = ['table/etat', ...M.map(([k]) => 'blocs/' + k)]; if (!e.id) continue; e.ancien = 1; } L.push(e); }
    if (this.vieux.length && !L.some(e => e.ancien)) await this.effaceAncien(); return L;
  }
  async ecrireEtat(id, e, blocs, nb, de) {
    const seq = e.seq, {objets, ...reste} = e, m = copie(reste), bs = this.bs[id] ||= {}; if (blocs.length) { const L = Array.from({length: nb}, () => ({})); for (const [k, o] of Object.entries(objets)) L[de(k)][k] = o; const T = blocs.map(b => [b, JSON.stringify(L[b])]); for (const [b, t] of T) { await this.db.doc(`blocs/${id}-${b}`).set({p: id, b, s: seq, o: t}); bs[b] = seq; } }
    await this.db.doc('table/' + id).set({...m, seq, blocs: nb, bs: {...bs}});
  }
  async effacePartie(id) { await this.db.doc('table/' + id).delete(); for (let b = 0; b < NB; b++) await this.db.doc(`blocs/${id}-${b}`).delete(); delete this.bs[id]; }
  async effaceAncien() { for (const c of this.vieux || []) await this.db.doc(c).delete(); this.vieux = []; }
  async lireCompte(c) { const d = await this.db.doc('comptes/' + idDoc(c)).get(); return d.exists ? {...d.data()} : null; } async ecrireCompte(c, v) { await this.db.doc('comptes/' + idDoc(c)).set({...v, cle: c}); }
  async listeSauvegardes() { const q = await this.db.collection('sauvegardes').get(); return q.docs.map(d => ({id: d.id, ...d.data(), j: JSON.parse(d.data().j || '[]')})); }
  async ecrireSauvegarde(id, m, e) { await this.db.doc('contenus/' + id).set({e: JSON.stringify(e)}); await this.db.doc('sauvegardes/' + id).set({...m, j: JSON.stringify(m.j)}); }
  async lireSauvegarde(id) { const d = await this.db.doc('contenus/' + id).get(); return d.exists ? JSON.parse(d.data().e) : null; }
  async effaceSauvegarde(id) { await this.db.doc('sauvegardes/' + id).delete(); await this.db.doc('contenus/' + id).delete(); }
}
export class LienArtefact extends Lien {
  constructor(D, index, {db, room, user}) { super(); Object.assign(this, {D, index, db, room, user}); this.genre = 'artefact'; this.morceaux = {}; this.metas = {}; this.blocsVus = {}; this.avance = []; }
  async ouvre() {
    [this.editeur, this.proprio] = await Promise.all([auPlus(this.user?.canEdit?.() ?? false, 6000), auPlus(this.user?.isOwner?.() ?? false, 6000)]); this.editeur = !!this.editeur; this.proprio = !!this.proprio;
    let ok; const premier = new Promise(r => ok = r);
    this.db.collection('table').onSnapshot(q => {
      const av = this.pid && this.metas[this.pid]; this.metas = {}; for (const d of q.docs) if (d.id !== 'etat') this.metas[d.id] = copie(d.data()); if (!this.h) this.liste2(Object.values(this.metas).filter(m => m.id).map(resumeDe).sort((a, b) => b.t - a.t));
      if (!this.h && this.pid) { if (av && !this.metas[this.pid] && !q.metadata?.fromCache) this.disparait(); else this.recale(); } ok(1);
    }, e => { this.dit('souci', e); ok(1); });
    if (this.room) this.salle(); else this.entendu = Promise.resolve(); await Promise.race([premier, attendre(10000)]); return this;
  }
  /** Affiche une partie : directement dans la fenêtre qui arbitre, sinon d'après la base et les messages. */
  async voir(id) {
    this.oublie?.(); this.oublie = null; this.blocsVus = {}; this.avance = []; this.tout = 0; this.e = null; this.pid = id; if (this.h) { const m = this.h.partie(id); if (!m) { this.pid = null; return 'Cette partie n’existe plus.'; } this.pose(m.e); return null; }
    if (!this.metas[id]) await attendre(1500); if (this.pid !== id) return null; let ok; const vu = new Promise(r => ok = r), f = () => { this.montree = null; ok(null); }; this.montree = f;
    this.oublie = this.db.collection('blocs').where('p', '==', id).onSnapshot(q => { if (this.pid !== id) return; for (const d of q.docs) { const v = d.data(); if (this.blocsVus[v.b]?.s !== v.s) this.blocsVus[v.b] = {s: v.s, o: JSON.parse(v.o || '{}'), neuf: 1}; } this.recale(); }, e => { this.dit('souci', e); ok('Cette partie n’a pas pu être lue.'); });
    const r = await Promise.race([vu, attendre(15000).then(() => 'La partie met trop de temps à s’ouvrir. Réessaie dans un instant.')]); if (r && this.pid === id && !this.e) this.pid = null; return r;
  }
  async sortir() { this.oublie?.(); this.oublie = null; await super.sortir(); }
  /** La base fait foi pour tout ce qu'elle a enregistré plus récemment que les messages reçus. */
  recale() {
    const m = this.metas[this.pid]; if (this.h || !m) return; const bs = m.bs || {}, complet = Array.from({length: m.blocs || NB}, (_, i) => i).every(i => this.blocsVus[i] && this.blocsVus[i].s >= (bs[i] || 0));
    if (!this.e || this.tout) {
      if (!complet || this.tout && m.seq < this.tout) return; this.tout = 0; const objets = {}; for (const b of Object.values(this.blocsVus)) { Object.assign(objets, copie(b.o)); b.neuf = 0; }
      const {bs: _, blocs: __, ...net} = m; this.pose({...net, objets}); const av = this.avance.splice(0); for (const d of av) if (d.s > m.seq) super.applique(d); this.montree?.(); return;
    }
    const O = {}; for (const [n, b] of Object.entries(this.blocsVus)) { if (!b.neuf) continue; b.neuf = 0; for (const [id, o] of Object.entries(b.o)) if ((this.vuO[id] || 0) <= b.s && JSON.stringify(this.e.objets[id]) !== JSON.stringify(o)) this.e.objets[id] = O[id] = copie(o); for (const id in this.e.objets) if (blocDe(id) === +n && !b.o[id] && (this.vuO[id] || 0) <= b.s) { delete this.e.objets[id]; O[id] = 0; } }
    let ch = null; if (m.seq >= (this.seq || 0)) { ch = {}; for (const [k, v] of Object.entries(m)) if (!['objets', 'blocs', 'bs'].includes(k) && JSON.stringify(this.e[k]) !== JSON.stringify(v)) { this.e[k] = copie(v); ch[k] = this.e[k]; } this.seq = m.seq; if (!Object.keys(ch).length) ch = null; }
    if (Object.keys(O).length || ch) this.dit('maj', {o: O, m: ch, j: ch?.journal ? [] : null});
  }
  applique(d) { if (this.h) return super.applique(d); if (d.p !== this.pid) return; if (d.fin) return this.disparait(); if (d.tout) { this.tout = Math.max(this.tout || 0, d.s); return this.recale(); } if (!this.e || this.tout) { this.avance.push(d); if (this.avance.length > 300) this.avance.shift(); return; } super.applique(d); }

  /* la salle : présences et messages */
  salle() {
    const R = this.room; let ok; this.entendu = new Promise(r => ok = r); let lance = 0; const compte = () => { if (!lance++) setTimeout(ok, 2600); }; if (R.connected?.()) compte(); R.onConnection?.(c => c && compte()); setTimeout(ok, 8000);
    R.on('hote', m => {
      const d = m.data || {}; if (m.sameTab) return; if (this.h) { if (d.t < this.h.depuis || d.t === this.h.depuis && m.peer < this.pairMoi()) this.cede(); else return this.battement(); }
      this.vuHote = Date.now(); const neuf = this.pairHote !== m.peer || this.nonce !== d.n, L = Array.isArray(d.q) ? d.q : []; this.pairHote = m.peer; this.nonce = d.n; ok(); if (this.etatHote !== 'pret') { this.etatHote = 'pret'; this.dit('hote', 'pret'); } this.notePairs(L.map(x => [x[0], x[1], x[3]])); if (neuf && this.identite) { this.presente(); if (this.file.length) this.envoie(); }
      const l = L.find(x => x[0] === this.pairMoi()); if (l && this.identite && l[1] === cleDe(this.identite.pseudo)) { if (!this.moi) this.avisRecu({ok: l[1], p: this.identite.pseudo}); for (const q of [...this.file]) if (q[0] <= (l[2] || 0)) this.acquitte(q[0]); }      // le battement rattrape un avis perdu
    });
    R.on('maj', m => { if (this.h || this.pairHote && m.peer !== this.pairHote) return; this.recolle(m.data); }); R.on('avis', m => { if (!this.h && m.data?.pair === this.pairMoi()) this.avisRecu(m.data); });
    R.onPeers(ch => {
      const moi = this.pairMoi(), vrai = p => p.peer !== moi && p.kind === 'viewer'; this.pairs = new Map(ch.peers.filter(vrai).map(p => [p.peer, {pair: p.peer, ...p.presence}])); this.dit('pairs');
      if (this.h) { for (const p of [...ch.joined, ...ch.updated]) if (vrai(p)) { if (p.presence.s) this.h.recoit(p.peer, p.presence); else if (this.h.sessions.has(p.peer)) this.h.quitte(p.peer); } for (const p of ch.left) this.h.quitte(p.peer); if (ch.joined.some(vrai)) { this.battement(); this.h.planifie(1); } }
      else if (ch.left.some(p => p.peer === this.pairHote)) this.perdu();
    });
    let n = 0; horloge(() => { this.h?.tic(); if (++n % 4) return; if (this.h) this.battement(); else if (this.etatHote === 'pret' && Date.now() - (this.vuHote || 0) > 24000) this.perdu(); });
  }
  perdu() { if (this.etatHote === 'perdu') return; this.etatHote = 'perdu'; this.pairHote = null; this.notePairs([]); this.abandonne('Le maître du jeu a quitté la table : la partie attend son retour.'); this.dit('hote', 'perdu'); if (this.identite && this.editeur && cleDe(this.identite.pseudo) === CLE_MJ) this.devientHote().then(() => this.presente()); }
  pairMoi() { return this.room?.peers().find(p => p.sameTab)?.peer || null; }
  battement() { const moi = this.pairMoi(); this.room?.emit('hote', {n: this.h.nonce, t: this.h.depuis, q: [...this.h.sessions].map(([p, s]) => [p === 'moi' ? moi : p, s.cle, this.h.vus.get(p) || 0, s.id || 0]).filter(x => x[0]).slice(0, 40)}).catch(() => {}); }
  recolle(d) { if (!d || d.p !== this.pid) return; if (d.i == null) return this.applique(d); const c = d.p + d.s, k = this.morceaux[c] ||= {t: Date.now(), l: []}; k.l[d.i] = d.t; if (k.l.filter(x => x != null).length === d.n) { delete this.morceaux[c]; try { this.applique(JSON.parse(k.l.join(''))); } catch { /* la base rattrapera */ } } for (const s in this.morceaux) if (Date.now() - this.morceaux[s].t > 20000) delete this.morceaux[s]; }
  emet(d) {
    const R = this.room; if (!R) return; const envoi = x => R.emit('maj', x).catch(() => {}); if (d.fin) return envoi(d); if (d.tout) return envoi({p: d.p, s: d.s, tout: 1}); if (!this.pairs.size) return; const j = JSON.stringify(d); if (octets(j) < 3600) return envoi(d);
    const T = 1150, n = Math.ceil(j.length / T); if (n > 26) return this.h.planifie(1); for (let i = 0; i < n; i++) envoi({p: d.p, s: d.s, i, n, t: j.slice(i * T, i * T + T)});
  }
  /** La fenêtre du maître du jeu prend l'arbitrage de toutes les parties. */
  async devientHote() {
    if (this.h) return; const h = new Hote({D: this.D, index: this.index, stock: new StockDb(this.db), diffuse: (id, d) => { if (id === this.pid) super.applique(d); this.emet(d); }, avis: (p, a) => { if (p === 'moi') this.avisRecu(a); else this.room?.emit('avis', {pair: p, ...a}).catch(() => {}); }, catalogue: l => this.liste2(l), proprietaire: async p => p === 'moi' && this.proprio});
    await h.ouvre(); this.oublie?.(); this.oublie = null; this.h = h; h.souci = (e, n) => this.dit('souci', e, n); h.presents = () => { const moi = this.pairMoi(); this.notePairs([...h.sessions].map(([p, s]) => [p === 'moi' ? moi || p : p, s.cle, s.id])); this.battement(); };
    this.liste2(h.resume()); if (this.pid) { const m = h.partie(this.pid); if (m) this.pose(m.e); else this.disparait(); } this.etatHote = 'pret'; this.dit('hote', 'pret'); this.battement(); h.enregistre(); for (const p of this.room?.peers() || []) if (!p.sameTab && p.kind === 'viewer') h.recoit(p.peer, p.presence);
  }
  cede() { const id = this.pid; this.h.arrete(); this.h = null; if (id) this.voir(id); }          // une autre fenêtre du maître du jeu tenait déjà la table
  async presente() {
    const {pseudo} = this.identite, mj = cleDe(pseudo) === CLE_MJ, non = m => this.avisRecu({ko: m}); if (!this.h && this.etatHote !== 'pret') { await this.entendu; if (!this.identite) return; if (mj && this.editeur && this.etatHote !== 'pret') try { await this.devientHote(); } catch (e) { return non('Les parties n’ont pas pu être lues : ' + (e?.message || e?.code || 'erreur inconnue') + '. Réessaie dans un instant.'); } }
    if (this.h) return this.h.recoit('moi', {s: this.lettre('moi', this.h.nonce)}); if (!this.room) return non('Cette visite ne peut pas rejoindre la salle. Connecte-toi à Claude, puis demande au maître du jeu de t’inviter par courriel depuis le bouton de partage.');
    if (this.etatHote !== 'pret') return non(mj ? 'Le compte du maître du jeu s’ouvre depuis le compte Claude du propriétaire de la page, ou d’un éditeur.' : 'Le maître du jeu n’est pas encore à la table. Laisse cette page ouverte : tu entreras tout seul dès qu’il arrive.');
    for (let i = 0; i < 12 && !this.pairMoi(); i++) await attendre(300); if (!this.pairMoi()) return non('La salle n’a pas encore répondu. Réessaie dans un instant.');
    const envoi = this.identite, dire = essai => { if (this.identite !== envoi || this.moi || this.h || this.etatHote !== 'pret') return; if (essai > 3) return non('Le maître du jeu ne répond pas. Réessaie dans un instant.'); this.presence({s: {...this.lettre(this.pairMoi(), this.nonce), e: essai}}); setTimeout(() => dire(essai + 1), 6000); }; if (this.moi) this.presence({s: this.lettre(this.pairMoi(), this.nonce)}); else dire(0);
  }
  commande(c) { if (!this.h && octets(JSON.stringify(c)) > 3300) return Promise.resolve(c.f === 'importer' ? 'Importe ce fichier depuis la fenêtre qui arbitre la partie.' : 'C’est trop long pour être envoyé d’un coup : raccourcis le texte.'); return super.commande(c); }
  envoie() { if (this.h) return this.h.recoit('moi', {q: this.file.map(q => [q[0], q[1], q[3]])}); const L = []; let t = 0; for (const [n, c, , id] of this.file) { t += octets(JSON.stringify(c)) + 40; if (t > 3300 && L.length) break; L.push([n, c, id]); } this.presence({q: L.length ? L : null}); }
  acquitte(n, m) { super.acquitte(n, m); if (!this.h) this.envoie(); }
  presence(p) { this.room?.presence(p).catch(() => {}); }
  deconnecter() { super.deconnecter(); if (this.h) this.h.quitte('moi'); this.room?.presence({s: null, q: null, c: null, t: null}).catch(() => {}); }
  sauvegardes() { return new StockDb(this.db).listeSauvegardes(); }
  async compteMJ() { return this.editeur ? !!(await new StockDb(this.db).lireCompte(CLE_MJ))?.pk : true; } async effaceMJ() { const s = new StockDb(this.db); await s.ecrireCompte(CLE_MJ, {p: 'Mxgistral', pk: ''}); }
}

/** Choisit le lien selon l'endroit où la page est ouverte. */
export async function ouvreLien(D, index, dire) {
  if (globalThis.DYNASTY_SERVEUR) { const u = new URL('ws', location.href); u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:'; return new LienServeur(u.href).ouvre(); }
  if (globalThis.claude?.use) { dire?.('Connexion à la salle'); const [db, room, user] = await Promise.all(['db', 'room', 'user'].map(n => auPlus(Promise.resolve(claude.use(n)).catch(() => null), 12000))); if (db) return new LienArtefact(D, index, {db, room, user}).ouvre(); }
  return new LienLocal(D, index).ouvre();
}
