/* The Shield demo. It runs the same kind of checks as the app, inside this page. Nothing is sent. */
import { $, $$, still } from './util.js';
import { sound } from './sound.js';

const luhn = d => { let s = 0, dbl = false; for (let i = d.length - 1; i >= 0; i--, dbl = !dbl) { let n = +d[i]; if (dbl) { n *= 2; if (n > 9) n -= 9; } s += n; } return s % 10 === 0; };
const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
const verhoeff = d => [...d].reverse().reduce((c, n, i) => D[c][P[i % 8][+n]], 0) === 0;
const RULES = [
  ['a card number', /\b(?:\d[ -]?){13,19}\b/g, m => { const d = m.replace(/\D/g, ''); return d.length >= 13 && d.length <= 19 && !/^(\d)\1+$/.test(d) && luhn(d); }],
  ['an Aadhaar number', /\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b/g, m => verhoeff(m.replace(/\D/g, ''))],
  ['an API key', /\b(?:sk-[A-Za-z0-9_-]{16,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,})/g, () => true],
  ['a password', /\bpassword\s*(?:is|:|=)\s*(\S{5,}[^\s,.;])/gi, () => true],
  ['an email address', /\b[\w.+-]+@[\w-]+\.[\w.]{2,}\b/g, () => true]
];
export function find(t) {
  const out = [];
  for (const [name, re, ok] of RULES) for (const m of t.matchAll(re)) {
    if (!ok(m[0])) continue;
    const v = (m[1] || m[0]).trim(), i = m.index + m[0].lastIndexOf(v);
    if (!out.some(x => i < x.i + x.v.length && x.i < i + v.length)) out.push({ name, v, i });
  }
  return out.sort((a, b) => a.i - b.i);
}

export function guard(hooks = {}) {
  const form = $('#chat'), box = $('#say'), log = $('#log'), ask = $('#ask'), tell = $('#shieldsay'); let held = null;
  const bubble = (parts, cls) => {
    const p = document.createElement('p'); p.className = cls || '';
    for (const [text, gone] of parts) { const s = document.createElement(gone ? 'mark' : 'span'); s.textContent = text; p.append(s); }
    log.append(p); while (log.children.length > 1) log.firstChild.remove();
  };
  const close = () => { ask.hidden = true; form.classList.remove('held'); };
  form.addEventListener('submit', e => {
    e.preventDefault(); const t = box.value.trim(); if (!t) return; const f = find(t);
    if (!f.length) { bubble([[t]]); box.value = ''; tell.textContent = 'Nothing private in that one. It went straight through.'; sound.send(); return; }
    held = { t, f }; $('#found').textContent = 'Wait. That has ' + [...new Set(f.map(x => x.name))].join(' and ') + ' in it.';
    $('#what').textContent = f.map(x => x.v).join(', '); ask.hidden = false; form.classList.add('held'); sound.stop(); tell.textContent = ''; hooks.caught && hooks.caught();
    if (!still) form.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-2px)' }, { transform: 'none' }], { duration: 340, easing: 'ease-out' });
    $('#out').focus({ preventScroll: true });
  });
  $('#out').onclick = () => {
    const parts = []; let at = 0; for (const x of held.f) { if (x.i > at) parts.push([held.t.slice(at, x.i)]); parts.push(['removed', true]); at = x.i + x.v.length; }
    if (at < held.t.length) parts.push([held.t.slice(at)]);
    bubble(parts); close(); box.value = ''; tell.textContent = 'Your question went. The private part never left.'; sound.done();
  };
  $('#anyway').onclick = () => { bubble([[held.t]], 'risky'); close(); box.value = ''; tell.textContent = 'Sent as it was. Shield warns you. You decide.'; sound.send(); };
  ask.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); box.focus({ preventScroll: true }); } });
  $$('[data-fill]').forEach(b => b.onclick = () => { box.value = b.dataset.fill; close(); tell.textContent = ''; box.focus({ preventScroll: true }); sound.tick(); });
}
