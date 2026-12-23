/* Les comptes : le mot de passe ne quitte jamais l'appareil. On en tire une paire de clés ; l'arbitre ne garde que la clé publique
   et vérifie une signature propre à cette connexion. */
import * as ed from '../lib/noble/ed25519.js';
import {sha512} from '../lib/noble/sha512.js';
import {sha256} from '../lib/noble/sha256.js';
import {pbkdf2Async} from '../lib/noble/pbkdf2.js';
import {cleDe} from './moteur.js';
ed.etc.sha512Sync = (...m) => sha512(ed.etc.concatBytes(...m));
export const hex = u => [...u].map(b => b.toString(16).padStart(2, '0')).join('');
export const deHex = h => new Uint8Array((String(h).match(/../g) || []).map(x => parseInt(x, 16)));
const txt = s => new TextEncoder().encode(s), TOURS = 160000;
/** Pseudo et mot de passe -> graine secrète (hexadécimal). */
export async function graine(pseudo, mdp) {
  const cle = cleDe(pseudo), sel = sha256(txt('dynasty-table|compte|' + cle)), m = txt(String(mdp).normalize('NFKC'));
  if (globalThis.crypto?.subtle) { const k = await crypto.subtle.importKey('raw', m, 'PBKDF2', false, ['deriveBits']); return hex(new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: TOURS}, k, 256))); }
  return hex(await pbkdf2Async(sha256, m, sel, {c: TOURS, dkLen: 32}));
}
export const publique = g => hex(ed.getPublicKey(deHex(g)));
const message = (cle, pair, nonce, neuf) => txt(['dynasty-table', cle, pair, nonce, neuf ? 'inscription' : 'connexion'].join('|'));
export const signe = (g, cle, pair, nonce, neuf) => hex(ed.sign(message(cle, pair, nonce, neuf), deHex(g)));
export function verifie(pk, sig, cle, pair, nonce, neuf) { try { return /^[0-9a-f]{64}$/.test(pk) && /^[0-9a-f]{128}$/.test(sig) && ed.verify(deHex(sig), message(cle, pair, nonce, neuf), deHex(pk)); } catch { return false; } }
export const pseudoValide = p => { const s = String(p || '').normalize('NFKC').trim().replace(/\s+/g, ' '); return s.length >= 2 && s.length <= 24 && /^[\p{L}\p{N} _.\-']+$/u.test(s) ? s : null; };
