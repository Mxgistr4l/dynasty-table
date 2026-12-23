/* Petits bruits de table, fabriqués à la volée. */
let ctx, muet = false; const bruitBlanc = {};
export const reglerSon = m => { muet = m; };
function depart() { if (muet) return null; try { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; } catch { return null; } }
function souffle(c, d) { const k = d.toFixed(2); if (bruitBlanc[k]) return bruitBlanc[k]; const b = c.createBuffer(1, c.sampleRate * d, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 3; return bruitBlanc[k] = b; }
export function bruit(t, v = 1) {
  const c = depart(); if (!c || !navigator.userActivation?.hasBeenActive && navigator.userActivation) return; const n = c.currentTime, g = c.createGain(); g.connect(c.destination);
  const coup = (f, q, a, d) => { const s = c.createBufferSource(); s.buffer = souffle(c, d); const l = c.createBiquadFilter(); l.type = 'bandpass'; l.frequency.value = f; l.Q.value = q; const h = c.createGain(); h.gain.value = a * v; s.connect(l).connect(h).connect(g); s.start(n); }, note = (f, a, d) => { const o = c.createOscillator(), h = c.createGain(); o.frequency.value = f; h.gain.setValueAtTime(a * v, n); h.gain.exponentialRampToValueAtTime(.0001, n + d); o.connect(h).connect(g); o.start(n); o.stop(n + d); };
  if (t === 'pose') { coup(1500 + Math.random() * 500, 1.4, .5, .07); note(210, .10, .07); } else if (t === 'leve') coup(2600, 1, .12, .05); else if (t === 'de') { coup(900 + Math.random() * 700, 2.2, .8, .08); note(150, .12, .06); } else if (t === 'papier') coup(4200, .6, .22, .2); else if (t === 'metal') { note(2350, .05, .22); note(3170, .035, .16); coup(5200, 3, .1, .05); } else if (t === 'cloche') { note(660, .12, 1.1); note(990, .06, .8); note(1652, .03, .5); }
}
