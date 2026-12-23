/* Petits outils de page : créer des éléments sans jamais interpréter un texte reçu, ouvrir une fenêtre, dessiner une vignette. */
export const $ = s => document.querySelector(s);
/** Espaces insécables devant les signes doubles : la ligne ne commence jamais par un deux-points. */
export const typo = s => typeof s === 'string' ? s.replace(/ ([:;!?»])/g, '\u00a0$1').replace(/« /g, '«\u00a0') : s;
/** h('button.btn.pri', {onclick}, 'Texte', …) */
export function h(sel, p, ...L) {
  const [tag, ...cl] = sel.split('.'), e = document.createElement(tag || 'div'); if (cl.length) e.className = cl.join(' '); if (tag === 'button') e.type = 'button';
  if (p != null && (typeof p !== 'object' || p.nodeType || Array.isArray(p))) { L.unshift(p); p = null; }
  for (const [k, v] of Object.entries(p || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (k === 'html') e.innerHTML = v; else if (k === 'data') Object.assign(e.dataset, v); else if (!k.includes('-') && k in e && !['list', 'form', 'role'].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...L.flat(9).filter(x => x != null && x !== false && x !== true && x !== '' && x !== 0).map(typo)); return e;
}
export const options = (L, v) => L.map(([k, n]) => h('option', {value: k, selected: String(k) === String(v)}, n));
export const pluriel = (n, un, des = un + 's') => `${n}\u00a0${n > 1 ? des : un}`;
export const sansAccent = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const heure = t => new Date(t).toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'});
export const jour = t => new Date(t).toLocaleString('fr-FR', {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'});
/** Lecture et écriture d'un petit réglage de ce navigateur ; un refus du navigateur est sans conséquence. */
export const reglage = {lit(k, d = null) { try { const v = localStorage.getItem('dynasty-table:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, ecrit(k, v) { try { v == null ? localStorage.removeItem('dynasty-table:' + k) : localStorage.setItem('dynasty-table:' + k, JSON.stringify(v)); } catch { /* rien à faire */ } }};
