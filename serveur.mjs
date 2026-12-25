/* Serveur Dynasty : il sert la page, tient les parties et les garde sur ce disque (dossier « donnees »).
   Lancement : node serveur.mjs [--port 3000] [--internet] [--sans-navigateur] */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn, exec} from 'node:child_process';
import zlib from 'node:zlib';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {randomBytes, createHash, webcrypto} from 'node:crypto';
import {WebSocketServer} from 'ws';
globalThis.crypto ??= webcrypto;
const ICI = path.dirname(fileURLToPath(import.meta.url)), PAQUETS = fs.readdirSync(ICI).filter(f => /^dynasty-\d+\.pack$/.test(f)).sort(), SITE = path.join(PAQUETS.length ? deplie() : ICI, 'site'), HEBERGE = PAQUETS.length > 0 || !!process.env.RENDER;
const [{Hote, idPartie, aPrive, vuPar}, {CLE_MJ}, {complete}] = await Promise.all(['hote', 'moteur', 'plans'].map(n => import(pathToFileURL(path.join(SITE, 'js', n + '.js')).href)));
/** Version en ligne : le site voyage dans quelques fichiers « .pack » posés à côté de ce programme. Il se déplie au démarrage dans le dossier temporaire du serveur. */
function deplie() {
  const B = PAQUETS.map(f => fs.readFileSync(path.join(ICI, f))), h = createHash('sha1'); for (const b of B) h.update(b); const d = path.join(os.tmpdir(), 'dynasty-' + h.digest('hex').slice(0, 12)), fait = path.join(d, 'complet'); if (fs.existsSync(fait)) return d;
  for (const z of B) { const b = zlib.gunzipSync(z), n = b.readUInt32LE(0); let p = 4 + n; for (const [nom, taille, t] of JSON.parse(b.subarray(4, p).toString())) { const f = path.join(d, nom); if (!f.startsWith(d + path.sep)) throw new Error('Nom de fichier refusé : ' + nom); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f, b.subarray(p, p += taille)); fs.utimesSync(f, t, t); } }
  fs.writeFileSync(path.join(d, 'package.json'), '{"type": "module"}'); fs.writeFileSync(fait, ''); return d;
}

const DON = process.env.DYNASTY_DONNEES || path.join(ICI, 'donnees'), arg = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : process.argv[i + 1] || true; };
for (const d of ['', 'comptes', 'sauvegardes', 'parties']) fs.mkdirSync(path.join(DON, d), {recursive: true});

/* ---------- rangement : des fichiers JSON, écrits d'un seul coup ---------- */
const lire = f => { try { return JSON.parse(fs.readFileSync(path.join(DON, f), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') { console.error(`Fichier illisible : ${f} (${e.message})`); try { fs.copyFileSync(path.join(DON, f), path.join(DON, f + '.abime')); } catch { /* rien à garder */ } } return null; } };
const ecrire = (f, v) => {
  const p = path.join(DON, f), t = p + '.' + process.pid + '.tmp'; fs.writeFileSync(t, JSON.stringify(v));
  for (let i = 0; ; i++) try { fs.renameSync(t, p); return; } catch (e) { if (i > 7) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30 * (i + 1)); }      // sous Windows, un antivirus peut tenir le fichier un instant
};
const nomSur = s => encodeURIComponent(s).replace(/[%*.!'()~]/g, c => '_' + c.charCodeAt(0).toString(16)), idSur = s => /^[a-z0-9-]{1,40}$/.test(s);
const stock = {
  async lireParties() { const L = fs.readdirSync(path.join(DON, 'parties')).filter(f => f.endsWith('.json')).map(f => lire('parties/' + f)).filter(e => e && idPartie(e.id)), v = lire('table.json'); if (v?.id && !L.some(e => e.id === v.id)) L.push({...v, ancien: 1}); return L; },
  async ecrireEtat(id, e) { ecrire(`parties/${id}.json`, e); }, async effacePartie(id) { if (idPartie(id)) fs.rmSync(path.join(DON, 'parties', id + '.json'), {force: true}); },
  async effaceAncien() { const f = path.join(DON, 'table.json'); if (fs.existsSync(f)) fs.renameSync(f, path.join(DON, 'table-premiere-version.json')); },
  async lireCompte(c) { return lire(`comptes/${nomSur(c)}.json`); }, async ecrireCompte(c, v) { ecrire(`comptes/${nomSur(c)}.json`, {...v, cle: c}); },
  async listeSauvegardes() { return fs.readdirSync(path.join(DON, 'sauvegardes')).filter(f => f.endsWith('.info.json')).map(f => lire('sauvegardes/' + f)).filter(Boolean); },
  async ecrireSauvegarde(id, m, e) { ecrire(`sauvegardes/${id}.json`, e); ecrire(`sauvegardes/${id}.info.json`, {id, ...m}); },
  async lireAtelier() { return lire('atelier.json'); }, async ecrireAtelier(m) { ecrire('atelier.json', m); },
  async lireSauvegarde(id) { return idSur(id) ? lire(`sauvegardes/${id}.json`) : null; }, async effaceSauvegarde(id) { if (idSur(id)) for (const x of ['.info.json', '.json']) fs.rmSync(path.join(DON, 'sauvegardes', id + x), {force: true}); },
};

/* ---------- la page ---------- */
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.md': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8'};
const serre = new Map(), serveur = http.createServer((q, r) => {          // serre : les textes déjà compressés
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; } if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405).end(); return; } if (p.endsWith('/')) p += 'index.html';
  const f = path.normalize(path.join(SITE, p)), type = TYPES[path.extname(f)]; if (!f.startsWith(SITE + path.sep) || !type) { r.writeHead(404, {'content-type': 'text/plain; charset=utf-8'}).end('Page introuvable'); return; }
  fs.stat(f, (e, s) => {
    if (e || !s.isFile()) { r.writeHead(404, {'content-type': 'text/plain; charset=utf-8'}).end('Page introuvable'); return; } const tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`, h = {'content-type': type, etag: tag, 'cache-control': /\.(jpg|png|webp|mp3|ogg|woff2)$/.test(f) ? 'public, max-age=3600' : 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer'}; if (q.headers['if-none-match'] === tag) { r.writeHead(304, h).end(); return; }
    if (f === path.join(SITE, 'index.html')) { const t = fs.readFileSync(f, 'utf8').replace('<script type="module"', '<script>globalThis.DYNASTY_SERVEUR = 1</script>\n<script type="module"'); r.writeHead(200, {...h, 'x-frame-options': 'DENY'}).end(q.method === 'HEAD' ? '' : t); return; }
    if (/^(text|application)\//.test(type) && s.size > 1400 && /\bgzip\b/.test(q.headers['accept-encoding'] || '')) { let z = serre.get(f); if (z?.tag !== tag) { z = {tag, b: zlib.gzipSync(fs.readFileSync(f), {level: 7})}; serre.set(f, z); } r.writeHead(200, {...h, 'content-encoding': 'gzip', vary: 'accept-encoding', 'content-length': z.b.length}).end(q.method === 'HEAD' ? '' : z.b); return; }
    const m = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || ''); if (m && (m[1] || m[2])) {
      const a = m[1] ? +m[1] : Math.max(0, s.size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], s.size - 1) : s.size - 1; if (a > b || a >= s.size) { r.writeHead(416, {'content-range': `bytes */${s.size}`}).end(); return; }
      r.writeHead(206, {...h, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${s.size}`, 'content-length': b - a + 1}); if (q.method === 'HEAD') r.end(); else fs.createReadStream(f, {start: a, end: b}).on('error', () => r.destroy()).pipe(r); return;
    }
    r.writeHead(200, {...h, 'accept-ranges': 'bytes', 'content-length': s.size}); if (q.method === 'HEAD') r.end(); else fs.createReadStream(f).on('error', () => r.destroy()).pipe(r);
  });
});

/* ---------- la table ---------- */
const D = complete(JSON.parse(fs.readFileSync(path.join(SITE, 'data/jeu.json'), 'utf8'))), C = JSON.parse(fs.readFileSync(path.join(SITE, 'data/cartes.json'), 'utf8')), P = new Map(); let adresses = [];
const net = v => String(v ?? '').trim().replace(/^["'«\s]+|["'»\s]+$/g, ''), serreCode = v => net(v).toLowerCase().replace(/\s+/g, ''), voulu = net(Object.entries(process.env).find(([k, v]) => k.trim().toUpperCase().replace(/-/g, '_') === 'DYNASTY_CODE' && net(v))?.[1]);
let code = voulu || lire('code.json'); if (!code) { code = randomBytes(4).toString('hex'); ecrire('code.json', code); }
const envoie = (w, o) => { if (w.readyState === 1) w.send(typeof o === 'string' ? o : JSON.stringify(o)); }, tous = (o, sauf) => { const t = JSON.stringify(o); for (const c of P.values()) if (c.pair !== sauf) envoie(c.w, t); };
const h = await new Hote({D, C, stock, diffuse: (id, d) => { const t = JSON.stringify({t: 'maj', d}), p = aPrive(d); for (const c of P.values()) if (c.v === id) { envoie(c.w, p ? {t: 'maj', d: vuPar(d, h.sessions.get(c.pair)?.cle)} : t); if (d.fin) c.v = null; } }, catalogue: l => tous({t: 'parties', l}), avis: (p, a) => { const c = P.get(p); if (c) { envoie(c.w, {t: 'avis', a}); if (a.ok) { console.log(`${heure()}  ${a.p} est à la table.`); if (a.ok === CLE_MJ) envoie(c.w, {t: 'adresses', l: adresses}); } } }, proprietaire: async (p, k) => {
  const c = P.get(p), t = serreCode(k); if (!c) return false; if (c.local || t && [code, code.slice(0, 40)].some(x => serreCode(x) === t)) return true;
  if (HEBERGE && !voulu) return 'Le serveur n’a trouvé aucune variable DYNASTY_CODE. Ajoute-la chez ton hébergeur (sur Render : onglet Environment), enregistre, attends la fin du redémarrage, puis réessaie.';
  if (!t) return HEBERGE ? 'Tape aussi le code du maître du jeu : c’est la valeur de la variable DYNASTY_CODE.' : 'Tape aussi le code affiché dans la fenêtre du serveur.'; return HEBERGE ? 'Ce code n’est pas la valeur de la variable DYNASTY_CODE du serveur. Compare-les caractère par caractère.' : 'Ce code n’est pas celui qui s’affiche dans la fenêtre du serveur.';
}, origine: p => P.get(p)?.ip || p}).ouvre();
h.souci = (e, n) => { if (e) console.error(`Enregistrement impossible (essai ${n}) : ${e.message}`); }; h.presents = () => pairs();
const heure = () => new Date().toLocaleTimeString('fr-FR', {hour: '2-digit', minute: '2-digit'}), pairs = () => tous({t: 'pairs', l: [...P.values()].map(c => ({pair: c.pair, cle: h.sessions.get(c.pair)?.cle || null, id: h.sessions.get(c.pair)?.id || null, ...c.p}))});
const RELAIS = ['x-forwarded-for', 'cf-connecting-ip', 'x-real-ip', 'forwarded', 'cf-ray'], propre = p => { const o = {}; if (p && typeof p === 'object') { if (p.c === null || Array.isArray(p.c) && p.c.length === 2 && p.c.every(Number.isFinite)) o.c = p.c; if (p.t === null || Array.isArray(p.t) && p.t.length <= 8 && p.t.every(x => typeof x === 'number' || typeof x === 'string' && x.length <= 48)) o.t = p.t; } return o; };
const wss = new WebSocketServer({noServer: true, maxPayload: 1 << 20, perMessageDeflate: {threshold: 2048}});
serveur.on('upgrade', (q, s, tete) => { const o = q.headers.origin; let bon = new URL(q.url, 'http://x').pathname === '/ws'; if (o) try { bon &&= new URL(o).host === (q.headers['x-forwarded-host'] || q.headers.host); } catch { bon = false; } if (!bon || P.size >= 60) { s.end('HTTP/1.1 403 Forbidden\r\n\r\n'); return; } wss.handleUpgrade(q, s, tete, w => wss.emit('connection', w, q)); });
wss.on('connection', async (w, q) => {
  const pair = randomBytes(9).toString('hex'), a = q.socket.remoteAddress || '', relais = RELAIS.some(x => q.headers[x]), local = /^(127\.|::1$|::ffff:127\.)/.test(a) && !relais, c = {pair, w, local, ip: relais ? String(q.headers['cf-connecting-ip'] || q.headers['x-forwarded-for'] || a).split(',')[0].trim() : a, p: {}, v: null, jetons: 200, t: Date.now(), vif: true}; P.set(pair, c);
  envoie(w, {t: 'bonjour', pair, nonce: h.nonce, mj: !!(await stock.lireCompte(CLE_MJ))?.pk, local, h: HEBERGE, l: h.resume()}); pairs(); w.on('pong', () => { c.vif = true; });
  w.on('message', b => { const n = Date.now(); c.jetons = Math.min(200, c.jetons + (n - c.t) * .08); c.t = n; if (--c.jetons < 0) return; let m; try { m = JSON.parse(b); } catch { return; } if (!m || typeof m !== 'object') return; if (m.p) { const p = propre(m.p); if (!h.sessions.has(pair)) return; for (const [k, v] of Object.entries(p)) if (v === null) delete c.p[k]; else c.p[k] = v; const id = h.sessions.get(pair).id; if (id) { const t = JSON.stringify({t: 'p', pair, p}); for (const x of P.values()) if (x.v === id && x.pair !== pair) envoie(x.w, t); } return; } if ('v' in m) { const M = typeof m.v === 'string' ? h.partie(m.v) : null; c.v = M ? m.v : null; if (m.v) envoie(w, vuPar({t: 'etat', p: m.v, e: M?.e || null}, h.sessions.get(pair)?.cle)); return; } if (m.fin) { h.quitte(pair); c.p = {}; return; } if (m.s || m.q) h.recoit(pair, {s: m.s, q: m.q}); });
  const part = () => { if (!P.delete(pair)) return; const s = h.sessions.get(pair); h.quitte(pair); if (s) console.log(`${heure()}  ${s.p} est parti.`); pairs(); }; w.on('close', part); w.on('error', part);
});
setInterval(() => { for (const c of P.values()) { if (!c.vif) { c.w.terminate(); continue; } c.vif = false; try { c.w.ping(); } catch { /* déjà parti */ } } }, 25000);

/* ---------- ouverture ---------- */
let port = +(arg('port') || process.env.PORT || 3000); const depart = port;
serveur.on('error', e => { if (e.code === 'EADDRINUSE' && port < depart + 12) { port++; serveur.listen(port, process.env.DYNASTY_HOTE); } else { console.error('Le serveur ne démarre pas : ' + e.message); process.exit(1); } });
serveur.listen(port, process.env.DYNASTY_HOTE, () => {
  port = serveur.address().port; const ici = `http://localhost:${port}`, reseau = Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => `http://${i.address}:${port}`); adresses = reseau.map(u => ({u, n: 'Même réseau Wi-Fi'}));
  console.log(`\n  Dynasty est ouvert${h.P.size ? `, ${h.P.size} partie${h.P.size > 1 ? 's' : ''} en cours` : ''}.\n\n  Sur cet ordinateur :    ${ici}`); for (const u of reseau) console.log(`  Sur le même Wi-Fi :     ${u}`); console.log(`\n  Le compte Mxgistral se crée depuis cet ordinateur. Depuis un autre appareil, il faut le code ${code}\n  ${voulu ? 'Ce code vient de la variable DYNASTY_CODE.' : 'Ce code a été tiré au hasard : aucune variable DYNASTY_CODE n’a été trouvée.'}\n  Laisse cette fenêtre ouverte pendant la partie ; ferme-la pour arrêter. Tout est gardé dans le dossier « donnees ».\n`);
  if (!arg('sans-navigateur')) exec(process.platform === 'win32' ? `start "" "${ici}"` : process.platform === 'darwin' ? `open "${ici}"` : `xdg-open "${ici}"`, () => {}); if (arg('internet')) internet().catch(e => console.error('  Le lien Internet n’a pas pu être créé : ' + e.message));
});
/** Un lien public temporaire, par le programme gratuit cloudflared de Cloudflare. */
async function internet() {
  const win = process.platform === 'win32', f = path.join(ICI, 'outils', win ? 'cloudflared.exe' : 'cloudflared'); let bin = f; if (!fs.existsSync(f)) { if (!win) bin = 'cloudflared'; else { const u = `https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-${process.arch === 'ia32' ? '386' : 'amd64'}.exe`; console.log('  Premier lien Internet : téléchargement de cloudflared (Cloudflare, environ 60 Mo)…'); const r = await fetch(u); if (!r.ok) throw new Error(`téléchargement refusé (${r.status})`); fs.mkdirSync(path.dirname(f), {recursive: true}); fs.writeFileSync(f + '.tmp', Buffer.from(await r.arrayBuffer())); fs.renameSync(f + '.tmp', f); } }
  const k = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://localhost:${port}`], {stdio: ['ignore', 'pipe', 'pipe']}); let vu = 0; const lit = b => { const m = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(String(b)); if (m && !vu) { vu = 1; adresses.unshift({u: m[0], n: 'Par Internet'}); console.log(`\n  Lien à envoyer à tes amis :  ${m[0]}\n  Il change à chaque lancement.\n`); for (const c of P.values()) if (h.sessions.get(c.pair)?.cle === CLE_MJ) envoie(c.w, {t: 'adresses', l: adresses}); } }; k.stdout.on('data', lit); k.stderr.on('data', lit); k.on('error', e => console.error('  cloudflared ne se lance pas : ' + e.message)); k.on('exit', () => { if (vu) console.log('  Le lien Internet est fermé.'); }); process.on('exit', () => k.kill());
}
const fin = async () => { clearTimeout(h.minuterie); for (const p of h.P.values()) try { ecrire(`parties/${p.id}.json`, p.m.e); } catch (e) { console.error(e.message); } process.exit(0); }; process.on('SIGINT', fin); process.on('SIGTERM', fin); process.on('SIGHUP', fin);
process.on('uncaughtException', e => console.error('Erreur :', e)); process.on('unhandledRejection', e => console.error('Erreur :', e));
