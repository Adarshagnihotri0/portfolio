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

const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5"/><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/></svg>';
const WARN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 4 5v6.2c0 5 3.4 9.4 8 10.8 4.6-1.4 8-5.8 8-10.8V5z"/></svg>';
const short = n => n.replace(/^an? /, '');
const esc = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
export function guard(hooks = {}) {
  const form = $('#chat'), box = $('#say'), log = $('#log'), ask = $('#ask'), tell = $('#shieldsay'), mirror = $('#chat .mirror'), spot = $('#spot'); let held = null, replyT = 0;
  const add = (el) => { log.append(el); while (log.children.length > 3) log.firstChild.remove(); };
  const bubble = (parts, cls) => {
    const p = document.createElement('p'); p.className = cls || '';
    for (const [text, gone] of parts) { if (gone) { const m = document.createElement('mark'); m.innerHTML = LOCK; m.append(text + ' redacted'); p.append(m); } else p.append(text); }
    add(p);
  };
  const reply = text => {
    clearTimeout(replyT); const d = document.createElement('p'); d.className = 'bot typing'; d.innerHTML = '<i></i><i></i><i></i>'; add(d);
    replyT = setTimeout(() => { d.className = 'bot'; d.textContent = text; }, still ? 0 : 900);
  };
  /* Shield reads along as you type, the way the app does */
  const look = () => {
    const t = box.value, f = find(t); let h = '', at = 0;
    for (const x of f) { h += esc(t.slice(at, x.i)) + '<mark>' + esc(x.v) + '</mark>'; at = x.i + x.v.length; }
    mirror.innerHTML = h + esc(t.slice(at)); mirror.style.transform = `translateX(${-box.scrollLeft}px)`;
    form.classList.toggle('hit', f.length > 0);
    spot.innerHTML = f.length ? WARN + 'Shield sees ' + [...new Set(f.map(x => x.name))].join(' and ') + '. Press send.' : '';
  };
  box.addEventListener('input', look); box.addEventListener('scroll', look); box.addEventListener('keyup', look); box.addEventListener('click', look); look();
  const close = () => { ask.hidden = true; form.classList.remove('held'); };
  form.addEventListener('submit', e => {
    e.preventDefault(); const t = box.value.trim(); if (!t) return; const f = find(t);
    if (!f.length) { bubble([[t]]); box.value = ''; look(); tell.textContent = 'Nothing private in that one. It went straight through.'; sound.send(); reply('Sure, happy to help with that.'); return; }
    held = { t, f }; $('#found').textContent = 'Wait. That has ' + [...new Set(f.map(x => x.name))].join(' and ') + ' in it.';
    $('#what').textContent = f.map(x => x.v).join(', '); ask.hidden = false; form.classList.add('held'); sound.stop(); tell.textContent = ''; hooks.caught && hooks.caught();
    if (!still) form.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-2px)' }, { transform: 'none' }], { duration: 340, easing: 'ease-out' });
    $('#out').focus({ preventScroll: true });
  });
  $('#out').onclick = () => {
    const parts = []; let at = 0; for (const x of held.f) { if (x.i > at) parts.push([held.t.slice(at, x.i)]); parts.push([short(x.name), true]); at = x.i + x.v.length; }
    if (at < held.t.length) parts.push([held.t.slice(at)]);
    bubble(parts); close(); box.value = ''; look(); tell.textContent = 'Sent with the private part redacted. It never left your Mac.'; sound.done();
    reply('I can help without that. ' + (held.f.some(x => /card/.test(x.name)) ? 'Declines are usually a bank block or a wrong expiry date.' : held.f.some(x => /password/.test(x.name)) ? 'Try “Forgot password” on the sign-in page.' : 'Check the key is active and has credit left.'));
  };
  $('#anyway').onclick = () => { bubble([[held.t]], 'risky'); close(); box.value = ''; look(); tell.textContent = 'Sent as it was. Shield warns you. You decide.'; sound.send(); reply('I can see your ' + short(held.f[0].name) + ' now. Please don’t share it in chats.'); };
  ask.addEventListener('keydown', e => { if (e.key === 'Escape') { close(); box.focus({ preventScroll: true }); } });
  $$('[data-fill]').forEach(b => b.onclick = () => { box.value = b.dataset.fill; close(); tell.textContent = ''; look(); box.focus({ preventScroll: true }); box.setSelectionRange(0, 0); box.scrollLeft = 0; look(); sound.tick(); if (!still) $('#chat .field').animate([{ transform: 'scale(1.02)' }, { transform: 'none' }], { duration: 300, easing: 'ease-out' }); });
}
