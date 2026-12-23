/* L'hôte : il tient les parties, reconnaît les joueurs, applique leurs commandes et enregistre tout.
   Le même code tourne dans le navigateur du maître du jeu et dans le serveur ; seuls changent le rangement et la diffusion. */
import {Moteur, CLE_MJ, cleDe} from './moteur.js';
import {verifie, pseudoValide, hex} from './identite.js';

export const NB = 8;                               // une partie est rangée en huit blocs : on ne récrit que ceux qui changent
export const blocDe = id => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % NB; };
export const idPartie = s => typeof s === 'string' && /^[a-z0-9]{4,24}$/.test(s);
/** Ce que le menu montre d'une partie. */
export const resumeDe = e => ({id: e.id, nom: e.nom, age: e.age, fin: e.fin, dec: e.dec, etape: e.etape, mode: e.mode, t: Math.floor((e.vu || e.cree || 0) / 60000) * 60000, j: Object.entries(e.joueurs || {}).map(([c, j]) => [c, j.p, j.d])});
const ESSAIS = 12, PAUSE = 300000, copie = x => JSON.parse(JSON.stringify(x));

export class Hote {
  /** stock : rangement ; diffuse(partie, maj) : à ceux qui la regardent ; avis(pair, objet) : à un seul ; catalogue(liste) : la liste des parties a changé ;
      proprietaire(pair, code) : peut-il créer le compte du maître du jeu ? ; origine(pair) : d'où viennent ses essais de mot de passe, pour les compter. */
  constructor({D, index, stock, diffuse, avis, catalogue, proprietaire, origine = p => p}) {
    Object.assign(this, {D, index, stock, diffuse, avis, catalogue, proprietaire, origine});
    this.nonce = hex(crypto.getRandomValues(new Uint8Array(12))); this.depuis = Date.now();
    this.P = new Map(); this.sessions = new Map(); this.vus = new Map(); this.rates = new Map(); this.ecrit = null; this.file = Promise.resolve();
  }
  async ouvre() {
    const L = await this.stock.lireParties(); let ancien = 0;
    for (const e of L) { if (!e?.objets || !e.id) continue; const p = this.range(e, e.id), v = p.m; v.seq = Math.max(v.seq, e.seq || 0) + 50; v.e.seq = v.seq; ancien ||= e.ancien ? 1 : 0; delete v.e.ancien; this.toutSale(p); }
    if (ancien) { await this.enregistre(); if (!this.panne) await this.stock.effaceAncien?.(); } this.liste = JSON.stringify(this.resume()); return this;
  }
  /** Installe une partie dans la mémoire de l'hôte. */
  range(e, id) { const m = new Moteur(this.D, this.index); m.remplace({...copie(e), id}); m.releve(); const p = {id, m, B: new Set(), M: false}; this.P.set(id, p); return p; }
  toutSale(p) { for (let i = 0; i < NB; i++) p.B.add(i); p.M = true; }
  partie(id) { return this.P.get(id)?.m || null; }
  resume() { return [...this.P.values()].map(p => resumeDe(p.m.e)).sort((a, b) => b.t - a.t); }
  /** Ce qu'un écran envoie : sa connexion signée (s) et ses commandes numérotées (q), avec la partie où il les donne. Tout passe dans l'ordre. */
  recoit(pair, p) { return this.file = this.file.then(() => this.lit(pair, p)).catch(e => console.error('Commande abandonnée', e)); }
  async lit(pair, p) {
    if (!p || typeof p !== 'object') return; const s = p.s, R = [];
    if (s && s.n === this.nonce && this.sessions.get(pair)?.g !== s.g) await this.connecte(pair, s);
    if (Array.isArray(p.q)) for (const l of p.q.slice(0, 60)) {
      if (!Array.isArray(l)) continue; const [n, c, id] = l; if (!(n > (this.vus.get(pair) || 0)) || !c || typeof c !== 'object') continue;
      this.vus.set(pair, n); const S = this.sessions.get(pair); let r; try { r = S ? await this.commande(S, c, pair, typeof id === 'string' ? id : S.id) : 'Connecte-toi pour jouer.'; } catch (e) { console.error('Commande refusée', c.o, e); r = 'Cette commande n’a pas été comprise.'; } R.push(r ? {n, m: r} : {n});
    }
    this.pousse(); for (const a of R) this.avis(pair, a);          // la table change d'abord, l'accusé de réception suit
  }
  async connecte(pair, s) {
    const d = this.origine(pair); let R = this.rates.get(d); if (!R || Date.now() - R.t > PAUSE) R = {n: 0, t: Date.now()}; if (R.n >= ESSAIS) return this.avis(pair, {ko: 'Trop d’essais. Attends cinq minutes avant de recommencer.', x: 1});
    const nom = pseudoValide(s.p), cle = cleDe(s.p), non = m => { this.rates.set(d, {n: R.n + 1, t: Date.now()}); this.avis(pair, {ko: m, x: 1}); };
    if (!nom) return non('Pseudo de 2 à 24 caractères : lettres, chiffres, espaces, tirets.'); if (!verifie(s.k, s.g, cle, pair, s.n, !!s.i)) return non('Connexion refusée : la signature ne correspond pas.');
    const c = await this.stock.lireCompte(cle);
    if (s.i) {
      if (c?.pk) return non('Ce pseudo a déjà un compte. Choisis « Se connecter ».'); if (cle === CLE_MJ && !(await this.proprietaire(pair, s.c))) return non('Ce pseudo est réservé au maître du jeu.');
      await this.stock.ecrireCompte(cle, {p: c?.p || nom, pk: s.k, t: Date.now()});
    } else {
      if (!c?.pk) return non(c ? 'Le mot de passe a été réinitialisé : choisis « Créer un compte » pour en définir un nouveau.' : 'Aucun compte à ce pseudo. Choisis « Créer un compte ».'); if (c.pk !== s.k) return non('Mot de passe incorrect.');
    }
    const p = c?.p || nom; this.sessions.set(pair, {cle, g: s.g, p, id: this.sessions.get(pair)?.cle === cle ? this.sessions.get(pair).id : null}); this.rates.delete(d); this.avis(pair, {ok: cle, p}); this.presents?.();
  }
  quitte(pair) { const s = this.sessions.delete(pair); this.vus.delete(pair); if (s) this.presents?.(); }
  async commande(S, c, pair, id) {
    const cle = S.cle, mj = cle === CLE_MJ, P = this.P.get(id);
    if (c.o === 'entre') { const q = this.P.get(c.id); if (!q) return 'Cette partie n’existe plus.'; S.id = q.id; q.m.inscrit(cle, S.p); q.m.e.vu = Date.now(); q.M = true; this.presents?.(); return null; }
    if (c.o === 'sort') { S.id = null; this.presents?.(); return null; }
    if (c.o === 'mj' && mj) {
      try {
        switch (c.f) {
          case 'nouvelle': { if (!idPartie(c.id) || this.P.has(c.id)) return 'Cette partie existe déjà.'; if (this.P.size >= 40) return 'Quarante parties sont déjà ouvertes : supprimes-en une.'; const m = new Moteur(this.D, this.index); m.nouvelle(c); m.releve(); m.e.vu = Date.now(); const p = {id: c.id, m, B: new Set(), M: false}; this.P.set(c.id, p); this.toutSale(p); this.planifie(1); return null; }
          case 'supprimer': { const q = this.P.get(c.id); if (!q) return 'Cette partie n’existe plus.'; await this.sauve(q.m, 'Avant suppression : ' + q.m.e.nom, true); this.P.delete(q.id); for (const s of this.sessions.values()) if (s.id === q.id) s.id = null; await this.ecrit; await this.stock.effacePartie(q.id); this.diffuse(q.id, {p: q.id, fin: 1}); this.presents?.(); return null; }
          case 'liste': this.avis(pair, {liste: await this.stock.listeSauvegardes()}); return null;
          case 'effacer': await this.stock.effaceSauvegarde(String(c.id)); return null;
          case 'charger': case 'importer': {
            const e = c.f === 'charger' ? await this.stock.lireSauvegarde(String(c.id)) : c.e; if (!e?.objets || !Array.isArray(e.lignes)) return c.f === 'charger' ? 'Cette sauvegarde est introuvable.' : 'Ce fichier n’est pas une sauvegarde de Dynasty.';
            if (c.neuf) { if (!idPartie(c.neuf) || this.P.has(c.neuf)) return 'Cette partie existe déjà.'; const p = this.range(e, c.neuf); p.m.e.vu = Date.now(); this.toutSale(p); this.planifie(1); return null; }
            if (!P) return 'Entre d’abord dans une partie.'; await this.sauve(P.m, 'Avant chargement', true); this.installe(P, e); P.m.note(c.f === 'charger' ? `Sauvegarde rechargée : ${e.nom || 'partie'}, décennie ${e.dec}.` : 'Partie reprise depuis un fichier.', '', 'e'); return null; }
          case 'sauver': if (!P) return 'Entre d’abord dans une partie.'; await this.sauve(P.m, c.nom); P.m.note(`Partie enregistrée : ${c.nom || P.m.e.nom}.`, '', 'e'); return null;
          case 'mdp': { const q = await this.stock.lireCompte(c.cle); if (!q) return 'Compte inconnu.'; if (c.cle === CLE_MJ) return 'Ton propre mot de passe ne se réinitialise pas d’ici.'; await this.stock.ecrireCompte(c.cle, {p: q.p, pk: '', t: Date.now()}); P?.m.note(`Mot de passe de ${q.p} réinitialisé.`, '', 'e'); return null; }
        }
      } catch (e) { return 'Enregistrement impossible : ' + (e?.message || e?.code || 'erreur inconnue') + '.'; }
    }
    if (!P) return 'Entre d’abord dans une partie.'; const r = P.m.traite(cle, c); if (!r) { P.m.e.vu = Date.now(); P.M = true; } return r;
  }
  /** Remplace une partie par une sauvegarde ; ceux qui y sont assis aujourd'hui gardent leur place. */
  installe(P, e) { const j = P.m.e.joueurs; P.m.remplace({...copie(e), id: P.id}); for (const [c, v] of Object.entries(j)) if (!P.m.e.joueurs[c]) P.m.inscrit(c, v.p); P.m.synchro(); P.tout = true; }
  async sauve(m, nom, auto) {
    const e = m.e, id = (auto ? 'auto-' : 's') + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
    await this.stock.ecrireSauvegarde(id, {nom: String(nom || e.nom || 'Partie').slice(0, 80), t: Date.now(), age: e.age, dec: e.dec, etape: e.etape, auto: auto ? 1 : 0, j: Object.values(e.joueurs).filter(x => x.d).map(x => [x.p, x.d]), n: Object.keys(e.objets).length}, e);
    if (auto) { const L = (await this.stock.listeSauvegardes()).filter(s => s.auto).sort((a, b) => b.t - a.t); for (const s of L.slice(8)) await this.stock.effaceSauvegarde(s.id); } return id;
  }
  /** Diffuse ce qui a changé et prévoit l'enregistrement. */
  pousse() {
    let sale = 0, vite = 0; for (const p of this.P.values()) {
      if (p.tout) { p.tout = false; p.m.releve(); p.m.e.seq = ++p.m.seq; this.toutSale(p); this.diffuse(p.id, {p: p.id, s: p.m.seq, tout: 1, e: p.m.e}); sale = vite = 1; continue; }
      const d = p.m.releve(); if (d) { d.p = p.id; if (d.o) for (const id in d.o) p.B.add(blocDe(id)); p.M = true; this.diffuse(p.id, d); } if (p.M || p.B.size) sale = 1;
    }
    if (sale) this.planifie(vite); const l = this.resume(), t = JSON.stringify(l); if (t !== this.liste) { this.liste = t; this.catalogue?.(l); }
  }
  planifie(vite) { if (this.arret) return; if (this.minuterie) { if (!vite) return; clearTimeout(this.minuterie); } const d = vite ? 60 : 1600; this.echeance = Date.now() + d; this.minuterie = setTimeout(() => this.sonne(), d); }
  sonne() { clearTimeout(this.minuterie); this.minuterie = null; this.echeance = 0; this.enregistre(); }
  /** Appelé chaque seconde par une horloge que le navigateur ne ralentit pas quand la fenêtre passe à l'arrière-plan. */
  tic() { if (this.echeance && Date.now() >= this.echeance) this.sonne(); }
  /** Une seule écriture à la fois ; en cas d'échec, tout sera récrit un peu plus tard. */
  async enregistre() {
    if (this.arret) return; if (this.ecrit) { this.encore = 1; return this.ecrit; } const L = [...this.P.values()].filter(p => p.M || p.B.size); if (!L.length) return;
    this.ecrit = (async () => { for (const p of L) { const B = [...p.B]; p.B.clear(); p.M = false; try { await this.stock.ecrireEtat(p.id, p.m.e, B, NB, blocDe); if (this.panne) { this.panne = 0; this.souci?.(null, 0); } } catch (e) { for (const b of B) p.B.add(b); p.M = true; this.panne = (this.panne || 0) + 1; this.souci?.(e, this.panne); setTimeout(() => this.planifie(), Math.min(30000, 2000 * this.panne)); break; } } })();
    await this.ecrit; this.ecrit = null; if (this.encore) { this.encore = 0; this.planifie(); }
  }
  arrete() { this.arret = true; clearTimeout(this.minuterie); }
}
