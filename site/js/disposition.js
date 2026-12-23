/* Disposition de la table, en millimètres. Origine au centre du plateau de la table, x vers la droite, z vers le joueur du sud.
   Ce fichier est lu par le navigateur et par l'arbitre (moteur.js) : une pièce tombe donc à la même hauteur partout. */
export const K = 841 / 4242;                       // millimètres par pixel des cartes d'origine
export const TABLE = {x0: -1560, z0: -930, x1: 1560, z1: 930};
export const NSIEGES = 16;
/* Les quatre cartes, à la même échelle ; indices de data/jeu.json : 0 Europe, 1 Afrique, 2 Asie, 3 Amériques. */
export const PLATEAUX = [
  {x: -518.5, z: -723.8, w: 841, h: 594.77},
  {x: -395.4, z: -117, w: 594.77, h: 841},
  {x: 334.5, z: -723.8, w: 644.73, h: 622.52},
  {x: -979, z: -723.8, w: 448.85, h: 773.99},
];
export const EP = 2;                               // épaisseur des plateaux
export const FRISE = {x: -518.5, z: -779, w: 841, h: 44, pas: 20, d0: 1415, n: 40};
export const posDecennie = d => d >= 1815 ? [FRISE.x + 820.5, FRISE.z + 30] : [FRISE.x + 12 + (d - 1415) / 10 * FRISE.pas, FRISE.z + 30];
export const surCarte = (x, z) => PLATEAUX.some(p => x >= p.x && x <= p.x + p.w && z >= p.z && z <= p.z + p.h);

/* Plateau de suivi : une ligne par dynastie, le joueur tout à gauche, puis les deux lignes des ligues. */
const cols = [['jou', 20, 'Joueur'], ['dyn', 18, 'Dynastie'], ['suz', 18, 'Suzerain'], ['dep', 84, 'Dépendances'], ['p', 58, 'Puissance'], ['r', 46, 'Revenu'], ['t', 62, 'Trésorerie'],
  ['a1', 38, 'Armée I'], ['a2', 38, 'Armée II'], ['f1', 38, 'Flotte I'], ['f2', 38, 'Flotte II'], ['al', 80, 'Alliances'], ['ri', 33, 'Rivalités']];
export const LIGNES = 19, LIGUES = [['cat', 'Ligue catholique'], ['pro', 'Ligue protestante']];
export const SUIVI = (() => {
  const x = 222, z = -78, m = 9, gap = 3, tete = 27, pas = 25.6, hc = 23, pasL = 30, hL = 27.4; let cx = x + m; const c = [];
  for (const [k, w, n] of cols) { c.push({k, n, x: cx, w}); cx += w + gap; }
  const zL = z + tete + LIGNES * pas + 5; return {x, z, tete, w: cx - gap + m - x, h: zL + 2 * pasL + m - 3 - z, lignes: LIGNES, pas, hc, z1: z + tete, zL, pasL, hL, xL: x + m + 92, col: c, sol: 1.6, bord: 4.6};
})();
export const ligneZ = r => SUIVI.z1 + r * SUIVI.pas;                      // bord nord de la case de la ligne r
export const ligueZ = i => SUIVI.zL + i * SUIVI.pasL;
export const colonne = k => SUIVI.col.find(c => c.k === k);
/* Emplacements ronds d'une ligne : le joueur, la dynastie, le suzerain, quatorze dépendances, cinq alliances (les trois dernières en plus de la règle), deux rivalités. */
export const NDEP = 14;
export const loges = r => {
  const zc = ligneZ(r) + SUIVI.hc / 2, L = [], q = Object.fromEntries(SUIVI.col.map(c => [c.k, c]));
  for (const k of ['jou', 'dyn', 'suz']) L.push({k, i: 0, x: q[k].x + q[k].w / 2, z: k === 'dyn' ? zc - 2.6 : zc});          // le nom de la dynastie est écrit sous son disque
  for (let i = 0; i < NDEP; i++) L.push({k: 'dep', i, x: q.dep.x + 6 + (i % 7) * 12, z: zc + (i < 7 ? -5.8 : 5.8)});
  for (let i = 0; i < 5; i++) L.push({k: 'al', i, x: q.al.x + 8 + i * 16, z: zc});
  for (let i = 0; i < 2; i++) L.push({k: 'ri', i, x: q.ri.x + 8.5 + i * 16, z: zc});
  return L;
};
export const loge = (r, k, i = 0) => loges(r).find(l => l.k === k && l.i === i);
/* Places d'une ligue : deux rangs serrés. */
export const NLIG = 72;
export const placeLigue = (i, n) => [SUIVI.xL + 7 + (n % 36) * 14, ligueZ(i) + SUIVI.hL / 2 + (n < 36 ? -6.6 : 6.6)];
/** Case du plateau de suivi sous un point : {r, k}, {l} pour une ligue, ou null. */
export function caseSuivi(x, z) {
  if (x < SUIVI.x || x > SUIVI.x + SUIVI.w || z < SUIVI.z1 || z > SUIVI.z + SUIVI.h) return null;
  if (z >= SUIVI.zL - 1) { const i = Math.floor((z - SUIVI.zL + 1) / SUIVI.pasL); return i < 2 ? {r: -1, k: 'lig', l: LIGUES[i][0], i} : null; }
  const r = Math.min(LIGNES - 1, Math.floor((z - SUIVI.z1) / SUIVI.pas));
  for (const c of SUIVI.col) if (x >= c.x - 1.5 && x <= c.x + c.w + 1.5) return {r, k: c.k};
  return {r, k: ''};
}
/* Les pions des joueurs sans dynastie attendent sur une tablette, sous le plateau de suivi. */
export const VESTIAIRE = {x: 232, z: SUIVI.z + SUIVI.h + 40, pas: 30, cols: 20, h: 30, sol: 2};
export const placeVestiaire = n => [VESTIAIRE.x + 15 + (n % VESTIAIRE.cols) * VESTIAIRE.pas, VESTIAIRE.z + 15];

/* La réserve : piles sans fin. Chaque pile est un emplacement ; prendre un pion ne la réduit pas. */
export const CASIERS = {
  etats: {x: -1100, z: 92, cols: 16, rows: 9, pas: 16.2, titre: 'Marqueurs territoriaux'},
  dyns: {x: -1100, z: 296, cols: 10, rows: 2, pas: 17, titre: 'Marqueurs de possession'},
  divers: {x: -820, z: 92, cols: 4, rows: 2, pas: 34, titre: 'Empire, cités et troupes grises'},
  cubes: {x: -820, z: 216, cols: 3, rows: 1, pas: 34, titre: 'Cubes de comptage'},
};
export const DIVERS = ['se', 'el', 'emp', 'dec', 'dev', 'fort', 'gris'];
export const FEUILLES = [{k: 'traite', x: 1080, z: -640}, {k: 'mariage', x: 1200, z: -640}, {k: 'emprunt', x: 1320, z: -640}];
export const ENCRIER = {x: 1440, z: -650};
export const TRAITES = [{x: 1000, z: -540, w: 540, h: 430, titre: 'Traités en vigueur'}, {x: -1540, z: -700, w: 540, h: 760, titre: 'Mariages, emprunts et contrats'}];
export const PISTE = {x: -640, z: 700, r: 92};         // plateau à dés
export const CORBEILLE = {x: -1078, z: 760, r: 64};
export const PAQUET = {x: 912, z: 12};                 // cartes de la décennie
export const DEVOILEES = {x: 968, z: -62, w: 570, h: 960, pas: 80, ligne: 130, cols: 7, rows: 7};
export const placeCarte = n => [DEVOILEES.x + 40 + (n % DEVOILEES.cols) * DEVOILEES.pas, DEVOILEES.z + 65 + Math.floor(n / DEVOILEES.cols) * DEVOILEES.ligne];

/* Hauteur du plan de pose, hors pièces. */
export function sol(x, z) {
  if (surCarte(x, z)) return EP;
  if (x >= FRISE.x && x <= FRISE.x + FRISE.w && z >= FRISE.z && z <= FRISE.z + FRISE.h) return EP;
  if (x >= SUIVI.x && x <= SUIVI.x + SUIVI.w && z >= SUIVI.z && z <= SUIVI.z + SUIVI.h) return SUIVI.sol;
  const v = VESTIAIRE; if (x >= v.x && x <= v.x + v.cols * v.pas && z >= v.z && z <= v.z + v.h) return v.sol;
  return 0;
}
export const versTable = (m, px, py) => [PLATEAUX[m].x + px * K, PLATEAUX[m].z + py * K];
