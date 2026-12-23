/* Le moteur d'image : rendu, caméra tenue autour de la table, lumières. Une unité = 1 dm ; le dessus de la table est à y = 0. */
import * as THREE from '../lib/three.module.min.js';
export {THREE};
export const U = .01;                              // millimètres -> unités
export const SOLY = -7.8, SALLE = {x: 46, z: 41, h: 33}, LOIN = 37;          // recul le plus grand de la caméra

export class Scene {
  constructor(canvas, qualite = 'haute') {
    this.canvas = canvas; this.qualite = qualite;
    const r = this.r = new THREE.WebGLRenderer({canvas, antialias: qualite !== 'basse', powerPreference: 'high-performance'});
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = qualite === 'basse' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    this.s = new THREE.Scene(); this.s.background = new THREE.Color('#120c08'); this.cam = new THREE.PerspectiveCamera(42, 1, .2, 150);
    /* cible au sol, distance, hauteur (angle depuis la verticale), azimut */
    this.vue = {x: 0, z: 0, d: 24, p: .82, a: 0}; this.but = {...this.vue}; this.horloge = performance.now(); this.anims = new Set(); this.avant = []; this.actif = 0;
    this.lumieres(); this.taille(); addEventListener('resize', () => this.taille());
    this.ray = new THREE.Raycaster();
  }
  get aniso() { return Math.min(this.qualite === 'basse' ? 4 : 16, this.r.capabilities.getMaxAnisotropy()); }
  lumieres() {
    const s = this.s, jour = this.jour = new THREE.DirectionalLight('#fff4e2', 2.3); jour.castShadow = true; const t = this.qualite === 'haute' ? 2048 : 1024; jour.shadow.mapSize.set(t, t); jour.shadow.bias = -.0004; jour.shadow.normalBias = .006; jour.shadow.radius = 2.2; s.add(jour, jour.target);
    this.dirJour = new THREE.Vector3(-.62, .92, -.18).normalize();
    this.ciel = new THREE.HemisphereLight('#e6ecf0', '#8a6e52', 1.15); s.add(this.ciel);
    this.flammes = []; for (const [x, y, z, c, i, d] of [[0, 1, -36, '#ff8a3a', 90, 34], [-16, 3.2, 9.6, '#ffc27a', 9, 14], [16, 3.2, 9.6, '#ffc27a', 9, 14], [0, 16, 0, '#ffd49a', 70, 46]]) { const l = new THREE.PointLight(c, i, d, 1.9); l.position.set(x, y, z); l.userData.i = i; s.add(l); this.flammes.push(l); }
  }
  ambiance(tex) {                 // reflets : une pièce sommaire, claire du côté des fenêtres
    const e = new THREE.Scene(), b = (w, h, d, x, y, z, c, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({color: new THREE.Color(c).multiplyScalar(k)})); m.position.set(x, y, z); e.add(m); };
    const mur = new THREE.Mesh(new THREE.BoxGeometry(40, 20, 40), new THREE.MeshBasicMaterial({color: '#a58a6c', side: THREE.BackSide})); e.add(mur); b(.5, 9, 7, -19, 2, -9, '#eaf2f6', 5); b(.5, 9, 7, -19, 2, 6, '#eaf2f6', 5); b(8, 5, .5, 0, -5, -19, '#ff9a4a', 2.4); b(4, .6, 4, 0, 8, 0, '#ffd9a0', 4); b(38, .5, 38, 0, -9.7, 0, '#5a4636', .8);
    const g = new THREE.PMREMGenerator(this.r); this.s.environment = g.fromScene(e, .03).texture; this.s.environmentIntensity = .7; g.dispose();
  }
  taille() { const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight, m = this.qualite === 'haute' ? 2 : this.qualite === 'moyenne' ? 1.5 : 1; this.r.setPixelRatio(Math.min(devicePixelRatio || 1, m)); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w / h < .8 ? 58 : 42; this.cam.updateProjectionMatrix(); if (this.dec) this.cadre(...this.dec); this.reveille(); }
  /** Décale le centre de l'image vers la partie que l'interface laisse libre (en pixels). */
  cadre(dx, dy) { this.dec = [dx, dy]; const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight; if (dx || dy) this.cam.setViewOffset(w, h, dx, dy, w, h); else this.cam.clearViewOffset(); this.reveille(); }
  reveille(ms = 1200) { this.actif = Math.max(this.actif, performance.now() + ms); }
  borne(v) { v.d = Math.max(1.6, Math.min(LOIN, v.d)); v.p = Math.max(.02, Math.min(1.42, v.p)); v.x = Math.max(-16.5, Math.min(16.5, v.x)); v.z = Math.max(-10.5, Math.min(10.5, v.z)); return v; }
  va(o, vite) { Object.assign(this.but, o); this.borne(this.but); if (vite) { Object.assign(this.vue, this.but); this.ombre = 1; } this.reveille(); }
  /** Applique la caméra, fait avancer les animations, dessine si quelque chose bouge. */
  image(t) {
    const dt = Math.min(.05, (t - this.horloge) / 1000); this.horloge = t; const v = this.vue, b = this.but, k = 1 - Math.exp(-dt * 11); let bouge = 0;
    let da = b.a - v.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    for (const c of ['x', 'z', 'd', 'p']) { const q = b[c] - v[c]; v[c] += q * k; bouge += Math.abs(q); } v.a += da * k; bouge += Math.abs(da);
    if (bouge > .002) { this.reveille(300); this.ombre = 1; }
    const sp = Math.sin(v.p), cp = Math.cos(v.p); this.cam.position.set(v.x + v.d * sp * Math.sin(v.a), v.d * cp, v.z + v.d * sp * Math.cos(v.a));
    const L = SALLE, p = this.cam.position; p.x = Math.max(-L.x + 1, Math.min(L.x - 1, p.x)); p.z = Math.max(-L.z + 1, Math.min(L.z - 1, p.z)); p.y = Math.min(L.h - 1.5, Math.max(.35, p.y)); this.cam.lookAt(v.x, 0, v.z);
    for (const f of this.anims) if (f(t, dt) === false) this.anims.delete(f); else this.reveille(100);
    for (const f of this.avant) f(t, dt);
    if (t > this.actif && t - (this.dernier || 0) < (this.qualite === 'basse' ? 160 : 66)) return false; this.dernier = t;            // au repos : une quinzaine d'images par seconde, pour les flammes
    if (this.ombre) { this.ombre = 0; const c = Math.max(3.2, Math.min(40, v.d * .8)), s = this.jour.shadow.camera; s.left = s.bottom = -c; s.right = s.top = c; s.near = 1; s.far = 90; s.updateProjectionMatrix(); this.jour.shadow.bias = -2.4 * (2 * c / this.jour.shadow.mapSize.x) / 89;       /* le décalage suit la finesse de l'ombre : ni stries de loin, ni pièces qui flottent de près */ const pas = c * 2 / 256; this.jour.target.position.set(Math.round(v.x / pas) * pas, 0, Math.round(v.z / pas) * pas); this.jour.position.copy(this.jour.target.position).addScaledVector(this.dirJour, 45); this.jour.target.updateMatrixWorld(); this.r.shadowMap.needsUpdate = true; }
    this.r.render(this.s, this.cam); return true;
  }
  ndc(x, y) { const b = this.canvas.getBoundingClientRect(); return new THREE.Vector2((x - b.left) / b.width * 2 - 1, -(y - b.top) / b.height * 2 + 1); }
  rayon(x, y) { this.ray.setFromCamera(this.ndc(x, y), this.cam); return this.ray.ray; }
  /** Point de la table, en millimètres, sous un point de l'écran, à la hauteur h (mm). */
  point(x, y, h = 0) { const r = this.rayon(x, y), t = (h * U - r.origin.y) / r.direction.y; if (!(t > 0) || t > 200) return null; return [(r.origin.x + r.direction.x * t) / U, (r.origin.z + r.direction.z * t) / U]; }
  ecran(x, y, z) { const v = new THREE.Vector3(x * U, y * U, z * U).project(this.cam), b = this.canvas.getBoundingClientRect(); return {x: (v.x + 1) / 2 * b.width + b.left, y: (1 - v.y) / 2 * b.height + b.top, devant: v.z < 1}; }
}

/* ---------- petits outils ---------- */
export function fusionne(L) {      // réunit des géométries déjà placées, avec leurs couleurs éventuelles
  let n = 0, m = 0; const G = L.map(g => { if (!g.index) { const c = g.attributes.position.count, i = new Uint32Array(c); for (let k = 0; k < c; k++) i[k] = k; g.setIndex(new THREE.BufferAttribute(i, 1)); } n += g.attributes.position.count; m += g.index.count; return g; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2), C = G.some(g => g.attributes.color) ? new Float32Array(n * 3).fill(1) : null, I = new Uint32Array(m); let a = 0, b = 0;
  for (const g of G) { const q = g.attributes, c = q.position.count; for (let k = 0; k < c; k++) { P[(a + k) * 3] = q.position.getX(k); P[(a + k) * 3 + 1] = q.position.getY(k); P[(a + k) * 3 + 2] = q.position.getZ(k); N[(a + k) * 3] = q.normal.getX(k); N[(a + k) * 3 + 1] = q.normal.getY(k); N[(a + k) * 3 + 2] = q.normal.getZ(k); if (q.uv) { T[(a + k) * 2] = q.uv.getX(k); T[(a + k) * 2 + 1] = q.uv.getY(k); } if (C && q.color) { C[(a + k) * 3] = q.color.getX(k); C[(a + k) * 3 + 1] = q.color.getY(k); C[(a + k) * 3 + 2] = q.color.getZ(k); } } for (let k = 0; k < g.index.count; k++) I[b + k] = g.index.getX(k) + a; a += c; b += g.index.count; }
  const R = new THREE.BufferGeometry(); R.setAttribute('position', new THREE.BufferAttribute(P, 3)); R.setAttribute('normal', new THREE.BufferAttribute(N, 3)); R.setAttribute('uv', new THREE.BufferAttribute(T, 2)); if (C) R.setAttribute('color', new THREE.BufferAttribute(C, 3)); R.setIndex(new THREE.BufferAttribute(I, 1)); return R;
}
export const boite = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (ry) g.rotateY(ry); return g.translate(x, y, z); };
export const tour = (pts, x = 0, y = 0, z = 0, n = 20) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n).translate(x, y, z);
export const cyl = (r1, r2, h, x = 0, y = 0, z = 0, n = 16) => new THREE.CylinderGeometry(r1, r2, h, n).translate(x, y, z);
/** Des textures de bois ou de pierre à l'échelle réelle : uv en unités, quelle que soit la face. */
export function uvMonde(g, e = 8, dx = 0) { g.computeBoundingBox?.(); const p = g.attributes.position, n = g.attributes.normal, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let a, b; if (ay > ax && ay > az) { a = p.getX(i); b = p.getZ(i); } else if (ax > az) { a = p.getZ(i); b = p.getY(i); } else { a = p.getX(i); b = p.getY(i); } u[i * 2] = a / e + dx; u[i * 2 + 1] = b / e; } g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); return g; }
const TEX = new THREE.TextureLoader();
export function texture(src, sc, {rep, srgb = true, bord = false} = {}) { return new Promise((ok, non) => TEX.load(src, t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = sc.aniso; if (!bord) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); ok(t); }, undefined, () => non(new Error(src)))); }
export function toile(w, h, dessine, sc) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); dessine(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (sc) { t.anisotropy = sc.aniso; sc.r.initTexture(t); } return t; }
