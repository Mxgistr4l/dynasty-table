/* Les mains du joueur : caméra, prise, transport, pose aimantée, menu d'une pièce. Souris, clavier et écran tactile. */
import {THREE, U, LOIN} from './scene.js';
import * as T from './disposition.js';
import {SORTES, VAL, PONT, placePion, appui, chevauche, peutToucher, peutBouger, destination, geree, lisible, CLE_MJ} from './moteur.js';
import {bruit} from './sons.js';
const RD = Math.PI / 180, AIMANT = new Set(['pos', 'ter', 'se', 'el', 'dec', 'emp', 'dev', 'fort']);

export class Mains {
  constructor(A) {
    this.A = A; this.sc = A.sc; this.c = A.sc.canvas; this.tenu = null; this.doigts = new Map(); this.touches = new Set(); this.nFantome = 0; this.fantomes = new Map();
    this.reperes = A.D.cites.map(c => { const [x, z] = T.versTable(c.m, c.x, c.y); return {c, x, z}; });
    const g = new THREE.RingGeometry(.5, .62, 40); g.rotateX(-Math.PI / 2); this.anneau = new THREE.Mesh(g, new THREE.MeshBasicMaterial({color: '#ffd45e', transparent: true, opacity: .95, depthWrite: false, toneMapped: false})); this.anneau.visible = false; this.anneau.renderOrder = 5; this.sc.s.add(this.anneau);
    const c = this.c, on = (t, f, o) => c.addEventListener(t, f, o); on('pointerdown', e => this.bas(e)); on('pointermove', e => this.bouge(e)); on('pointerup', e => this.haut(e)); on('pointercancel', e => this.annule(e)); on('pointerleave', () => { if (!this.tenu) this.survol(null); }); on('contextmenu', e => e.preventDefault()); on('wheel', e => this.molette(e), {passive: false}); on('dblclick', e => e.preventDefault());
    addEventListener('keydown', e => this.touche(e, 1)); addEventListener('keyup', e => this.touche(e, 0)); addEventListener('blur', () => { this.touches.clear(); if (this.tenu) this.lache(null); }); this.sc.avant.push((t, dt) => this.pas(t, dt));
  }
  get e() { return this.A.lien?.e; } get cle() { return this.A.moi?.cle; } get mj() { return this.cle === CLE_MJ; }
  /* ---------- ce qui est sous le curseur ---------- */
  vise(x, y) {
    const r = this.sc.rayon(x, y), pris = this.tenu?.ids; const h = this.A.P.vise(r, o => !o.id.startsWith('~') && !o.id.startsWith('§') && !pris?.includes(o.id)); const n = this.A.restent || 0;
    if (n > 0) { const top = n * .9, t = (top * U - r.origin.y) / r.direction.y, px = (r.origin.x + r.direction.x * t) / U - T.PAQUET.x, pz = (r.origin.z + r.direction.z * t) / U - T.PAQUET.z; if (t > 0 && Math.abs(px) < 36 && Math.abs(pz) < 61 && (!h || t < h.t)) return {id: '@paquet', k: 'carte', pile: ['carte', null], x: T.PAQUET.x, z: T.PAQUET.z, y: 0}; } return h?.o || null;
  }
  citeSous(x, z, d = 11) { let b = null, m = d; for (const r of this.reperes) { const q = Math.hypot(r.x - x, r.z - z); if (q < m) { m = q; b = r; } } return b; }
  /** Pourquoi je ne peux pas prendre cette pièce (true si je peux). */
  droit(o) {
    const e = this.e, moi = e?.joueurs[this.cle]; if (!e) return 'La table n’est pas encore prête.'; if (!this.cle) return 'Connecte-toi pour jouer.'; if (!this.A.lien.dedans) return 'Tu regardes cette partie : entre-y depuis le menu pour jouer.'; if (!o.pile) return peutToucher(e, this.cle, o); if (this.mj) return true; if (!moi?.d) return 'Pose d’abord ton pion à gauche d’une dynastie, sur le plateau de suivi.';
    const [k, n] = o.pile; if (k === 'pos' || k === 'ter') return true; if (k === 'dec') return 'Les marqueurs de découverte se posent tout seuls ; le maître du jeu peut en ajouter.'; if (['c1', 'c5', 'c10', 'dev', 'fort'].includes(k)) return e.droits.communs ? true : 'Le maître du jeu garde la main sur la réserve.'; if (k === 'feuille') return true; if (k === 'arm' || k === 'flo') return n === moi.d ? true : 'Ce pion est à une autre dynastie.'; return k === 'carte' ? 'Seul le maître du jeu touche aux cartes Événement.' : 'Seul le maître du jeu prend cette pièce.';
  }
  /* ---------- pose aimantée ---------- */
  aimante(o, x, z, libre) {
    if (libre) return [x, z, 0]; const s = T.caseSuivi(x, z);
    if (o.k === 'jou') { if (s && s.r >= 0 && this.e.lignes[s.r]) { const l = T.loge(s.r, 'jou'); return [l.x, l.z, 1]; } return [x, z, 0]; }
    if ((o.k === 'pos' || o.k === 'ter') && s?.l) { const pris = Object.values(this.e.objets).filter(q => T.caseSuivi(q.x, q.z)?.l === s.l).length; return [...T.placeLigue(s.i, Math.min(pris, T.NLIG - 1)), 1]; }
    if ((o.k === 'pos' || o.k === 'ter') && s) { const va = o.k === 'pos' ? ['al', 'ri'] : ['suz', 'dep', 'al', 'ri']; let b = null, m = 11; for (const l of T.loges(s.r)) { if (!va.includes(l.k)) continue; const d = Math.hypot(l.x - x, l.z - z); if (d < m) { m = d; b = l; } } if (b) return [b.x, b.z, 1]; }
    if (VAL[o.k] && s && ['p', 'r', 't', 'a1', 'a2', 'f1', 'f2'].includes(s.k)) { const c = T.colonne(s.k), z0 = T.ligneZ(s.r), nx = Math.floor((c.w + .4) / 7.6), pris = Object.values(this.e.objets).filter(q => VAL[q.k] && !this.tenu?.ids.includes(q.id) && Math.abs(q.x - c.x - c.w / 2) < c.w / 2 + 4 && Math.abs(q.z - z0 - 11) < 16); let b = null, m = 1e9; for (let i = 0; i < nx * 3; i++) { const u = c.x + 4 + (i % nx) * 7.6, v = z0 + 3.9 + Math.floor(i / nx) * 7.6; if (pris.some(q => Math.abs(q.x - u) < 5 && Math.abs(q.z - v) < 5)) continue; const d = Math.hypot(u - x, v - z); if (d < m) { m = d; b = [u, v, 1]; } } return b || [x, z, 0]; }
    if (o.k === 'arm' || o.k === 'gris' || o.k === 'flo') {          // un pion se range à côté de la cité visée, ou à bord d'un navire
      if (o.k !== 'flo') for (const n of Object.values(this.e.objets)) if (n.k === 'flo' && !Object.values(this.e.objets).some(q => q.s === n.id && q.id !== o.id)) { const c = Math.cos(n.a * RD), s2 = Math.sin(n.a * RD), px = n.x + PONT.x * c, pz = n.z - PONT.x * s2; if (Math.hypot(px - x, pz - z) < 9) return [px, pz, 1]; }
      const c = this.citeSous(x, z, 13); return c ? [...placePion(this.e.objets, o.k, c, o.id), 1, c.c.id] : [x, z, 0];
    }
    if (o.k === 'cal') { let b = null, m = 16; for (let d = 1415; d <= 1815; d += 10) { const [u, v] = T.posDecennie(d), q = Math.hypot(u - x, v - z); if (q < m) { m = q; b = [u, v, 1]; } } if (b) return b; }
    if (AIMANT.has(o.k)) { const c = this.citeSous(x, z, 12); if (c) return [c.x, c.z, 1]; } return [x, z, 0];
  }
  /* ---------- prise ---------- */
  /** Une pièce neuve prise dans la réserve à l'écran. */
  prendDepuis(k, n, x, y, clic) { if (this.tenu) this.lache(null); const p = this.sc.point(x, y, 0) || [this.sc.but.x / U, this.sc.but.z / U]; return this.prend({id: '@tiroir', k, x: p[0], z: p[1], y: 0, pile: [k, n]}, x, y, {clic}); }
  prend(o, x, y, {pile, clic} = {}) {
    const e = this.e, d = this.droit(o); if (d !== true) { this.A.ui.avis(d, 1); bruit('papier', .3); return false; } this.survol(null); this.A.ui.menu(null); this.A.ui.epingle(); this.A.ui.infos(null); let L;
    if (o.pile) { const [k, n] = o.pile, id = '~' + ++this.nFantome, p = {id, k, x: o.x, z: o.z, y: (o.y || 0) + 2, a: 0}; if (['pos', 'arm', 'flo'].includes(k)) p.d = n; if (k === 'ter' || k === 'gris') p.e = n || ''; if (k === 'feuille') p.m = n; if (k === 'arm' || k === 'flo') p.i = 1; if (k === 'se' || k === 'el') p.a = 45; this.A.P.montre(p, {anime: false}); L = [p]; }
    else { L = [{...o}]; if (pile) L.push(...Object.values(e.objets).filter(q => q.id !== o.id && q.y >= o.y + .5 && !SORTES[q.k].anneau && chevauche(q, o) && peutToucher(e, this.cle, q) === true).map(q => ({...q}))); for (const q of Object.values(e.objets)) if (q.s && L.some(p => p.id === q.s) && !L.some(p => p.id === q.id)) L.push({...q}); }
    L.sort((a, b) => a.y - b.y); const n0 = o.pile, plan = n0 ? 2 : o.y + SORTES[o.k].h * .4, p = this.sc.point(x, y, plan) || [o.x, o.z];          // la visée reste dans ce plan : la pièce tombe là où l'on pointe
    this.tenu = {L, ids: L.map(q => q.id), neuf: n0 || null, k: L[0].k, x: L[0].x, z: L[0].z, vx: L[0].x, vz: L[0].z, y: L[0].y, plan, a: L[0].a || 0, a0: L[0].a || 0, dx: n0 ? 0 : L[0].x - p[0], dz: n0 ? 0 : L[0].z - p[1], px: x, py: y, vit: 0, tx: 0, tz: 0, clic: !!clic, t0: performance.now()}; for (const id of this.tenu.ids) this.A.P.mouv.delete(id); this.A.ui.jeter(!!(this.cle)); bruit('leve'); this.vise2(x, y); return true;
  }
  vise2(x, y) {                     // où la pièce tenue doit aller
    const t = this.tenu, p = this.sc.point(x, y, t.plan); t.px = x; t.py = y; if (!p) return; t.x = Math.max(T.TABLE.x0 + 6, Math.min(T.TABLE.x1 - 6, p[0] + t.dx)); t.z = Math.max(T.TABLE.z0 + 6, Math.min(T.TABLE.z1 - 6, p[1] + t.dz)); const [ax, az, c, v] = this.aimante(t.L[0], t.x, t.z, this.touches.has('ctrl')); t.ax = ax; t.az = az; t.c = c; t.v = v || null; const o = {...t.L[0], x: ax, z: az, a: t.a}; t.sol = appui(this.e.objets, o, q => !t.ids.includes(q.id)); t.jet = this.A.ui.surCorbeille(x, y) || Math.hypot(t.x - T.CORBEILLE.x, t.z - T.CORBEILLE.z) < T.CORBEILLE.r; this.A.ui.jeterSur(t.jet); this.sc.reveille();
  }
  lache(ev) {
    const t = this.tenu, P = this.A.P, e = this.e; if (!t) return; this.tenu = null; this.anneau.visible = false; this.A.ui.jeter(false); this.envoiePresence(null); const o0 = t.L[0], retour = () => { if (t.neuf) P.cache(o0.id); else for (const id of t.ids) { const o = e.objets[id]; if (o) P.montre(o); else P.cache(id); } };
    if (!ev) return retour(); const dessus = document.elementFromPoint(ev.clientX, ev.clientY); if (!t.jet && dessus && dessus !== this.c && !dessus.closest('#jette')) return retour();          // relâchée sur l'interface : rien ne change
    if (t.jet) { if (t.neuf) { P.cache(o0.id); return; } bruit('papier'); this.A.commande({o: 'jette', l: t.ids}).then(r => { if (r) retour(); }); return; }
    if (o0.k === 'de' && !t.neuf && t.vit > 700) { P.montre(e.objets[o0.id]); this.A.commande({o: 'des', l: [o0.id]}); return; }
    const f = {...o0, x: t.ax ?? t.x, z: t.az ?? t.z, a: t.a};
    { const q = destination(e, this.cle, f, f.x, f.z); if (q !== true) { this.A.ui.avis(q, 1); return retour(); } if (!this.mj && t.neuf && f.k !== 'feuille' && !VAL[f.k]) { const b = peutBouger(e, this.cle, f), s = T.caseSuivi(f.x, f.z); if (b !== true && !s) { this.A.ui.avis(b, 1); return retour(); } } }
    const vers = T.caseSuivi(f.x, f.z), tenue = !t.neuf && geree(e, e.objets[o0.id] || o0);
    if (f.k === 'jou' || (f.k === 'ter' || f.k === 'pos') && (tenue || vers && (vers.l || vers.k === 'suz' || vers.k === 'dep'))) {          // la table range elle-même ces pièces : on attend sa réponse
      const c = t.neuf ? {o: 'cree', k: t.neuf[0], n: t.neuf[1], x: f.x, z: f.z} : {o: 'pose', l: [[o0.id, f.x, f.z, 0]]}; f.y = appui(e.objets, f, q => !t.ids.includes(q.id)); P.montre(f); setTimeout(() => bruit('pose'), 130); this.A.commande(c).then(r => { if (r || t.neuf) retour(); else setTimeout(() => { if (!this.tenu?.ids.includes(o0.id)) retour(); }, 60); }); if (f.k === 'jou') this.A.ui.pan.sig = null; return;
    }
    f.y = appui(e.objets, f, q => !t.ids.includes(q.id)); const son = VAL[f.k] || f.k === 'emp' ? 'metal' : f.k === 'feuille' || f.k === 'carte' ? 'papier' : 'pose'; setTimeout(() => bruit(son), 130);
    if (t.neuf) { const u = this.A.lien.moiCourt + ':' + ++this.nFantome; P.montre(f); this.fantomes.set(u, o0.id); this.A.commande({o: 'cree', k: t.neuf[0], n: t.neuf[1], x: f.x, z: f.z, a: f.a, u, v: t.v || undefined}).then(r => { if (r) { P.cache(o0.id); this.fantomes.delete(u); } setTimeout(() => { if (this.fantomes.get(u) === o0.id) { P.cache(o0.id); this.fantomes.delete(u); } }, 6000); }); if (t.clic && ev.shiftKey) this.prendDepuis(t.neuf[0], t.neuf[1], ev.clientX, ev.clientY, true); return f; }
    const c = Math.cos((t.a - t.a0) * RD), s = Math.sin((t.a - t.a0) * RD), l = []; for (const q of t.L) { const dx = q.x - o0.x, dz = q.z - o0.z, n = {...q, x: f.x + dx * c + dz * s, z: f.z - dx * s + dz * c, y: f.y + q.y - o0.y, a: (q.a || 0) + t.a - t.a0}; P.montre(n); if (!(q.s && t.ids.includes(q.s))) l.push(q.id === o0.id && t.v ? [q.id, n.x, n.z, n.a, t.v] : [q.id, n.x, n.z, n.a]); }
    this.A.commande({o: 'pose', l}).then(r => { if (r) return retour(); setTimeout(() => { for (const id of t.ids) if (!this.tenu?.ids.includes(id)) { const o = this.e.objets[id]; if (o) P.montre(o); } }, 900); });
  }
  /* ---------- souris et doigts ---------- */
  bas(e) {
    this.c.focus?.({preventScroll: true}); this.A.ui.menu(null); if (e.pointerType === 'touch') { this.doigts.set(e.pointerId, {x: e.clientX, y: e.clientY}); if (this.doigts.size === 2) { if (this.tenu) this.lache(null); this.cand = this.glisse = null; this.pince = this.mesure(); return; } if (this.doigts.size > 2) return; } try { this.c.setPointerCapture(e.pointerId); } catch { /* pointeur déjà parti */ }
    if (this.tenu?.clic) { if (e.button === 2) return this.lache(null); this.vise2(e.clientX, e.clientY); this.lache(e); return; } if (this.tenu) return;
    if (e.button === 2) { this.orbite = {x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, m: 0}; return; } const p = this.sc.point(e.clientX, e.clientY, 0);
    if (e.button === 1) { e.preventDefault(); this.glisse = p; return; } const o = this.vise(e.clientX, e.clientY); this.cand = {o, x: e.clientX, y: e.clientY, t: performance.now(), p, doigt: e.pointerType === 'touch'}; if (e.pointerType === 'touch' && o) this.long = setTimeout(() => { if (this.cand?.o === o && !this.tenu) { this.cand = null; this.contexte(o, e.clientX, e.clientY); } }, 560);
  }
  mesure() { const [a, b] = [...this.doigts.values()]; return {x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x)}; }
  bouge(e) {
    const x = e.clientX, y = e.clientY; this.curseur = [x, y]; if (e.pointerType === 'touch') { const q = this.doigts.get(e.pointerId); if (q) { q.x = x; q.y = y; } if (this.pince && this.doigts.size >= 2) { const m = this.mesure(), v = this.sc.but, p = this.pince; let da = m.a - p.a; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; const a0 = this.sc.point(p.x, p.y), a1 = this.sc.point(m.x, m.y); this.sc.va({d: v.d * p.d / Math.max(20, m.d), a: v.a + da, ...(a0 && a1 ? {x: v.x + (a0[0] - a1[0]) * U, z: v.z + (a0[1] - a1[1]) * U} : {})}); this.pince = m; return; } }
    if (this.orbite) { const o = this.orbite, dx = x - o.x, dy = y - o.y; o.m += Math.abs(dx) + Math.abs(dy); o.x = x; o.y = y; const v = this.sc.but; this.sc.va({a: v.a - dx * .0052, p: v.p - dy * .0042}); return; }
    if (this.glisse) { const p = this.sc.point(x, y, 0); if (p) { const v = this.sc.vue; this.sc.va({x: v.x + (this.glisse[0] - p[0]) * U, z: v.z + (this.glisse[1] - p[1]) * U}, 1); } return; }
    if (this.tenu) { this.vise2(x, y); return; } const c = this.cand;
    if (c) { if (Math.hypot(x - c.x, y - c.y) < (c.doigt ? 9 : 5)) return; clearTimeout(this.long); this.cand = null; if (c.o && c.o.id !== '@paquet') { if (this.prend(c.o, c.x, c.y, {pile: e.shiftKey})) this.vise2(x, y); else this.glisse = null; } else if (c.o) this.A.ui.avis('Clique sur le paquet pour révéler la carte suivante.'); else this.glisse = c.p; return; }
    if (e.pointerType !== 'touch') { this.attSurvol = [x, y]; } const p = this.sc.point(x, y, 0); if (p) this.envoiePresence(undefined, p);
  }
  haut(e) {
    if (e.pointerType === 'touch') { this.doigts.delete(e.pointerId); if (this.pince) { if (this.doigts.size < 2) this.pince = null; return; } } clearTimeout(this.long); if (this.orbite && e.button === 2) { const o = this.orbite; this.orbite = null; if (o.m < 6) { const p = this.vise(e.clientX, e.clientY); this.contexte(p, e.clientX, e.clientY); } return; } if (this.glisse) { this.glisse = null; return; }
    if (this.tenu && !this.tenu.clic) { this.lache(e); return; } const c = this.cand; this.cand = null; if (c && e.button !== 2) this.clic(c.o, e.clientX, e.clientY, e);
  }
  annule(e) { this.doigts.delete(e?.pointerId); this.pince = this.cand = this.glisse = this.orbite = null; if (this.tenu && !this.tenu.clic) this.lache(null); }
  molette(e) { e.preventDefault(); const f = Math.exp(Math.max(-90, Math.min(90, e.deltaY * (e.deltaMode ? 30 : 1))) * .0021), v = this.sc.but, p = this.sc.point(e.clientX, e.clientY, 0), d = Math.max(1.6, Math.min(LOIN, v.d * f)), k = 1 - d / v.d; this.sc.va({d, ...(p ? {x: v.x + (p[0] * U - v.x) * k, z: v.z + (p[1] * U - v.z) * k} : {})}); }
  /** Clic simple : chaque pièce répond à sa façon. */
  clic(o, x, y) {
    const e = this.e; if (!e) return; if (o?.id === '@paquet') { const d = this.droit(o); return d === true ? this.A.ui.reveleSuivante() : this.A.ui.avis(d, 1); } if (o?.k === 'de' && !o.pile) return this.A.commande({o: 'des', l: [o.id]}); if (o?.k === 'feuille') return o.pile ? this.A.ui.avis('Fais glisser une feuille hors du bloc pour en prendre une.') : this.A.ui.ouvreFeuille(o.id); if (o?.k === 'carte') return this.A.ui.lisCarte(o);
    const p = o && !o.pile ? [o.x, o.z] : this.sc.point(x, y, 2); if (!p) return; const s = T.caseSuivi(...p); if (s && ['p', 'r', 't', 'a1', 'a2', 'f1', 'f2'].includes(s.k) && e.lignes[s.r]) return this.A.ui.editeCase(s.r, s.k); if (s && s.k === 'dyn' && e.lignes[s.r]) return this.A.ui.fen.dynastie(e.lignes[s.r]); if (s?.l) return this.A.ui.fen.ligues(); if (o?.pile) { this.prend(o, x, y, {clic: 1}); return; } const v = this.citeSous(...p, 11); if (v) this.A.ui.ficheCite(v.c, x, y); else this.A.ui.epingle(null);
  }
  /* ---------- menu d'une pièce ---------- */
  contexte(o, x, y) {
    const A = this.A, e = this.e; if (!e) return; if (!o || o.pile) return this.menuCite(x, y); const d = this.droit(o), L = [], c = (n, f, ko) => L.push({n, f, ko}); if (o.k === 'feuille') c('Écrire ou lire', () => A.ui.ouvreFeuille(o.id)); if (o.k === 'carte' && (lisible(e, this.cle, o) || this.mj)) c('Lire', () => A.ui.lisCarte(o)); if (o.k === 'de') c('Lancer', () => A.commande({o: 'des', l: [o.id]}));
    if (d === true) { if (['arm', 'flo', 'gris', 'feuille', 'carte', 'dev', 'fort'].includes(o.k)) { c('Tourner d’un quart à gauche', () => A.commande({o: 'tourne', id: o.id, a: (o.a || 0) + 90})); c('Tourner d’un quart à droite', () => A.commande({o: 'tourne', id: o.id, a: (o.a || 0) - 90})); } if (o.k === 'carte') c(o.f ? 'Cacher la carte' : 'Montrer à la table', () => A.commande({o: 'retourne', id: o.id})); if (o.k === 'jou' && e.joueurs[o.cl]?.d) c('Rendre la dynastie', () => A.commande({o: 'jette', l: [o.id]})); if (geree(e, o) === 'etat') c('Sortir cet État du domaine', () => A.commande({o: 'jette', l: [o.id]})); else if (!['de', 'cal', 'jou'].includes(o.k)) c('Jeter à la corbeille', () => { bruit('papier'); A.commande({o: 'jette', l: [o.id]}); }); }
    if (this.mj) { if (o.k === 'jou') c('Compte et dynastie…', () => A.ui.fen.joueur(o.cl)); if (o.k === 'gris') { c('Nom et effectif…', () => A.ui.nommeGris(o)); c(o.pr ? 'Reprendre ce pion' : 'Confier à un joueur…', () => o.pr ? A.commande({o: 'mj', f: 'confie', id: o.id}) : A.ui.confie(o, x, y)); } if (o.k === 'ter') { c('Changer de dynastie…', () => A.ui.domaine(o.e)); c('Proclamation : changer de nom…', () => A.ui.fen.proclame(o.e)); const v = this.citeSous(o.x, o.z, 5)?.c; if (v) c('Révolte ici…', () => A.ui.fen.revolte(v.id)); } if (o.k === 'feuille') c(o.vu ? 'Annuler la validation' : 'Valider cette feuille', () => A.commande({o: 'mj', f: 'valide', id: o.id})); if (o.k === 'carte') c('Défausser', () => A.commande({o: 'mj', f: 'carte', id: o.c})); if (!geree(e, o) && o.k !== 'jou') c(o.l ? 'Déverrouiller' : 'Verrouiller', () => A.commande({o: 'mj', f: 'verrou', id: o.id})); }
    A.ui.menu(L, x, y, A.ui.nomPiece(o), d === true ? null : d);
  }
  /** Clic droit sur une cité : ce qu'on peut y faire. */
  menuCite(x, y) { const A = this.A, e = this.e, p = this.sc.point(x, y, 2), v = p && this.citeSous(...p, 11)?.c; if (!v || !e.id) return; const L = [{n: 'Voir la cité', f: () => A.ui.ficheCite(v, x, y)}]; if (this.A.lien.dedans && (this.mj || e.joueurs[this.cle]?.d)) { if (this.mj || e.etape === 5) L.push({n: 'Assiéger…', f: () => A.ui.fen.siege(v.id)}, {n: 'Livrer bataille ici…', f: () => A.ui.fen.bataille(v.id)}); if (this.mj) L.push({n: 'Révolte ici…', f: () => A.ui.fen.revolte(v.id)}); } A.ui.menu(L, x, y, v.n); }
  survol(o) { const P = this.A.P, id = o?.id || null; if (this.surv === id) return; this.surv = id; const d = o && o.id !== '@paquet' ? this.droit(o) : null; P.survole(o && o.id !== '@paquet' ? o : null, d === true ? '#ffd45e' : '#d9d2c4'); this.c.style.cursor = o ? d === true || o.id === '@paquet' && this.mj ? 'grab' : 'default' : ''; }
  /* ---------- clavier ---------- */
  touche(e, bas) {
    if (e.target.closest?.('input,textarea,select,dialog')) return; const k = e.code; this.touches[e.ctrlKey || e.metaKey || e.altKey ? 'add' : 'delete']('ctrl'); if (/^(Arrow|Key[WASD]$)/.test(k) && !e.ctrlKey && !e.metaKey) { if (e.target.closest?.('#tiroir,#joueurs,header') && k.startsWith('Arrow')) return; this.touches[bas ? 'add' : 'delete'](k); this.sc.reveille(); if (k.startsWith('Arrow')) e.preventDefault(); return; } if (!bas || !this.A.lien) return;
    if (k === 'Escape') { if (this.tenu) this.lache(null); this.A.ui.menu(null); this.A.ui.epingle(null); return; } if ((e.ctrlKey || e.metaKey) && k === 'KeyZ' && this.mj) { e.preventDefault(); this.A.commande({o: 'mj', f: 'annule'}); return; } if (e.ctrlKey || e.metaKey || e.altKey) return;
    const o = this.surv && this.e?.objets[this.surv]; if (k === 'KeyQ' || k === 'KeyE') { const d = (k === 'KeyQ' ? 1 : -1) * (e.shiftKey ? 90 : 15); if (this.tenu) { this.tenu.a = (this.tenu.a + d + 360) % 360; this.sc.reveille(); } else if (o && this.droit(o) === true) this.A.commande({o: 'tourne', id: o.id, a: (o.a || 0) + d}); }
    else if (k === 'KeyF' && o?.k === 'carte') this.A.commande({o: 'retourne', id: o.id}); else if ((k === 'Delete' || k === 'Backspace') && o) { const d = this.droit(o); if (d === true) { bruit('papier'); this.A.commande({o: 'jette', l: [o.id]}); } else this.A.ui.avis(d, 1); } else if (k === 'KeyP') this.sc.va({p: this.sc.but.p < .2 ? .8 : .02}); else if (k === 'KeyL') this.A.ui.noms(); else if (/^Digit[1-9]$/.test(k)) this.A.ui.vue(+k[5] - 1); else if (k === 'Space') { e.preventDefault(); this.A.ui.vue(0); }
  }
  /* ---------- à chaque image ---------- */
  pas(t, dt) {
    const K = this.touches; let dx = 0, dz = 0; if (K.has('ArrowLeft') || K.has('KeyA')) dx--; if (K.has('ArrowRight') || K.has('KeyD')) dx++; if (K.has('ArrowUp') || K.has('KeyW')) dz--; if (K.has('ArrowDown') || K.has('KeyS')) dz++;
    if (dx || dz) { const v = this.sc.but, s = v.d * dt * .75, c = Math.cos(v.a), n = Math.sin(v.a); this.sc.va({x: v.x + (dx * c + dz * n) * s, z: v.z + (-dx * n + dz * c) * s}); if (this.tenu) this.vise2(this.tenu.px, this.tenu.py); }
    if (this.attSurvol && !this.tenu && !this.glisse && !this.orbite) { const [x, y] = this.attSurvol; this.attSurvol = null; if (this.e) { const o = this.vise(x, y); this.survol(o); this.A.ui.infos(o, x, y, o ? null : this.sc.point(x, y, 2)); } }
    const h = this.tenu; if (!h) return; const P = this.A.P, k = 1 - Math.exp(-dt * 18), ox = h.vx, oz = h.vz, haut = Math.max(h.sol ?? 0, T.sol(h.x, h.z)) + (h.k === 'de' ? 40 : 20) + SORTES[h.k].h * .12; h.vx += (h.x - h.vx) * k; h.vz += (h.z - h.vz) * k; h.y += (haut - h.y) * (1 - Math.exp(-dt * 13)); const vx = (h.vx - ox) / Math.max(dt, .004), vz = (h.vz - oz) / Math.max(dt, .004); h.vit = h.vit * .7 + Math.hypot(vx, vz) * .3; h.tx += (Math.max(-.42, Math.min(.42, vz * .0007)) - h.tx) * .2; h.tz += (Math.max(-.42, Math.min(.42, -vx * .0007)) - h.tz) * .2;
    const c = Math.cos((h.a - h.a0) * RD), s = Math.sin((h.a - h.a0) * RD), o0 = h.L[0], pivot = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(h.tx, 0, h.tz)); for (const q of h.L) { const ux = q.x - o0.x, uz = q.z - o0.z, o = {...q, x: h.vx + ux * c + uz * s, z: h.vz - ux * s + uz * c, y: h.y + q.y - o0.y, a: (q.a || 0) + h.a - h.a0}, v = P.vues.get(q.id); if (!v) continue; v.aff = o; const m = P.matrice(o), cx = h.vx * U, cy = (h.y + SORTES[o0.k].h / 2) * U, cz = h.vz * U; m.premultiply(new THREE.Matrix4().makeTranslation(-cx, -cy, -cz)).premultiply(pivot).premultiply(new THREE.Matrix4().makeTranslation(cx, cy, cz)); P.place(q.id, m); }
    const r = SORTES[h.k].r || 9; this.anneau.visible = !h.jet; this.anneau.scale.setScalar((r + 2.4) * U / .56); this.anneau.position.set((h.ax ?? h.x) * U, ((h.sol ?? 0) + .5) * U, (h.az ?? h.z) * U); this.anneau.material.color.set(h.c ? '#ffd45e' : '#fff6dc'); this.sc.reveille(200); this.envoiePresence(h, [h.vx, h.vz]);
  }
  /** Mon curseur et la pièce que je tiens, pour les autres. */
  envoiePresence(h, p) { const L = this.A.lien; if (!L || !this.A.moi || L.genre === 'local') return; const t = performance.now(); if (h !== null && t - (this.tp || 0) < 60) return; this.tp = t; const q = {}; if (p) q.c = [Math.round(p[0]), Math.round(p[1])]; if (h === null) q.t = null; else if (h) { const o = h.L[0]; q.t = [h.neuf ? '' : o.id, o.k, o.d || o.e || o.m || '', Math.round(h.vx * 10) / 10, Math.round(h.vz * 10) / 10, Math.round(h.y * 10) / 10, h.a, o.i || 0]; } L.presence(q); }
}
