import Lenis from 'lenis';
import { $, $$, still, touch, clamp, ramp, media as M, S, END, MAC1 } from './util.js';
import { makeFilm } from './film.js';
import { guard } from './guard.js';
import { sound } from './sound.js';

const root = document.documentElement;

/* ---------- 3D ---------- */
let film = null;
try { film = makeFilm($('#film')); } catch (e) { console.warn('3D is off:', e.message); root.classList.add('flat'); }

/* ---------- one loop: smooth scroll, then the film, then the words ---------- */
const lenis = still || touch || !film ? null : new Lenis({ autoRaf: false, lerp: .075, wheelMultiplier: .85, syncTouch: false });
const ch = [['#top', 0, .75], ['#bhavishya', .75, 2.1], ['#shield', 2.1, 2.68], ['#mac', 2.68, MAC1], ['#demo', MAC1, S(3.95)], ['#hopper', S(3.95), S(5.35)]].map(([s, a, b]) => ({ el: $(s), a, b, top: 0, h: 0 }));
const say = { top: $('#top .foot'), bhavishya: $('#bhavishya .say'), demo: $('#demo .say'), hopper: $('#hopper .say') };
const beats = $$('#beats .beat').map(el => ({ el, a: +el.dataset.a, b: +el.dataset.b, i: -1, j: -1, o: -1, live: false }));
const navA = $$('header nav a'), bar = $('header nav .bar'), cue = $('.cue');
let watchTop = 1e9, meTop = 1e9, vh = innerHeight, tryTop = 1e9;
/* the video row: on wide screens the section is pinned and scrolling travels along it */
const track = $('#track'), cards = $$('#track .clip'), narrow = matchMedia('(max-width:900px),(max-aspect-ratio:19/20)');
const reel = { shift: 0, h: 0, mid: [], w: [], on: -1, x: -1, sk: 0, lx: 0, lt: 0 };
function measureReel() {
  const sec = $('#watch');
  if (narrow.matches) { sec.style.height = ''; reel.shift = 0; track.style.padding = ''; }
  else {
    const f = cards[0].offsetWidth, l = cards[cards.length - 1].offsetWidth;
    track.style.paddingLeft = (innerWidth - f) / 2 + 'px'; track.style.paddingRight = (innerWidth - l) / 2 + 'px';
    reel.shift = Math.max(0, track.scrollWidth - innerWidth); const h = Math.round(innerHeight * 1.2 + reel.shift * 1.1); if (sec._h !== h) { sec._h = h; sec.style.height = h + 'px'; }
  }
  reel.mid = cards.map(c => c.offsetLeft + c.offsetWidth / 2);
}
function measure() {
  vh = innerHeight; measureReel();
  for (const c of ch) { c.top = c.el.offsetTop; c.h = c.el.offsetHeight; }
  watchTop = $('#watch').offsetTop; reel.h = $('#watch').offsetHeight; meTop = $('#me').offsetTop; tryTop = $('#try').offsetTop;
  lastNav = -2;
}
measure(); addEventListener('resize', () => { measure(); lenis && lenis.resize(); }); addEventListener('load', measure);
new ResizeObserver(measure).observe(document.body);

const filmT = y => { let T = 0; for (const c of ch) if (y >= c.top - 1) T = c.a + (c.b - c.a) * clamp((y - c.top) / c.h); return T; };
const set = (el, k, v) => { el.style.setProperty(k, v.toFixed(3)); };
const op = (el, v) => { if (!el) return; const s = v.toFixed(3); if (el._o === s) return; el._o = s; el.style.opacity = s; el.style.pointerEvents = v < .4 ? 'none' : ''; };

let lastNotch = -1, lastNotchT = 0;
function words(T) {
  const prevT = lastNotchT; lastNotchT = T; if (Math.abs(T - prevT) > .3) lastNotchT = T;
  for (const b of beats) {
    const len = b.b - b.a, wi = Math.min(.07, len * .32), wo = Math.min(.04, len * .17);
    const i = still ? (T >= b.a && T < b.b ? 1 : 0) : ramp(T, b.a, b.a + wi), j = still ? i : ramp(T, b.a + wi * .45, b.a + wi * 1.25), o = still ? (T >= b.b ? 1 : 0) : ramp(T, b.b - wo, b.b);
    const live = i > .001 && o < .999;
    if (live !== b.live) { b.live = live; b.el.classList.toggle('live', live); if (live && T > lastNotch + .05 && Math.abs(T - prevT) < .3) sound.ui('notch'); if (live) lastNotch = T; }
    if (!live) continue;
    if (Math.abs(i - b.i) > .002) { b.i = i; set(b.el, '--i', i); }
    if (Math.abs(j - b.j) > .002) { b.j = j; set(b.el, '--j', j); }
    if (Math.abs(o - b.o) > .002) { b.o = o; set(b.el, '--o', o); }
  }
}

let lastNav = -2;
function chrome(y, T) {
  /* chapter controls appear when their shot is ready, and leave before the next one */
  const endFade = c => 1 - clamp((y - (c.top + c.h - vh)) / (vh * .35));
  op(say.top, film ? 1 - clamp((T - .16) / .06) : 1);
  op(say.bhavishya, film ? Math.min(endFade(ch[1]), clamp((T - .6) / .06), 1 - clamp((T - 1.0) / .04)) : 1);
  op(say.demo, film ? Math.min(endFade(ch[4]), clamp((T - S(2.74)) / .08)) : 1);
  op(say.hopper, film ? Math.min(endFade(ch[5]), clamp((T - S(4.74)) / .08)) : 1);
  if (cue) op(cue, 1 - clamp(T / .04));
  /* the menu underline slides to the chapter on screen */
  const mid = y + vh * .5;
  const n = mid >= meTop ? -1 : mid >= tryTop ? 4 : mid >= watchTop ? 3 : mid >= ch[5].top ? 2 : mid >= ch[2].top ? 1 : mid >= ch[1].top ? 0 : -1;
  if (n !== lastNav) {
    lastNav = n; navA.forEach((a, i) => a.classList.toggle('on', i === n));
    const a = navA[n]; bar.classList.toggle('on', !!a && a.offsetParent !== null);
    if (a && a.offsetParent) { bar.style.width = a.offsetWidth + 'px'; bar.style.transform = `translateX(${a.offsetLeft}px)`; }
  }
  const past = y > watchTop - 60; if (past !== root._past) { root._past = past; root.classList.toggle('past', past); }
  const light = y > meTop - 50; if (light !== root._light) { root._light = light; document.body.classList.toggle('light', light); }
}

let lastY = -1, py = 999, still2 = 0;
cards.forEach(c => { const a = c.querySelector('.cap small').textContent; c.style.setProperty('--c', /Shield/.test(a) ? '#63d6bf' : /Hopper/.test(a) ? '#ffd23f' : '#ffb35c'); });
const bigN = $('#watch .big-n b'), prog = $('#watch .prog'), ttl = $('#watch .ttl'), amb = $$('#watch .amb img'); let ambK = 0, ttlT = 0;
function caption(c) {
  const set = () => { ttl.querySelector('.t1 span').textContent = c.querySelector('.cap b').textContent; ttl.querySelector('.t2 span').textContent = c.querySelector('.cap small').textContent; };
  if (still || !ttl.querySelector('.t1 span').textContent) { set(); return; }
  clearTimeout(ttlT); ttl.classList.add('out');
  ttlT = setTimeout(() => { set(); ttl.classList.remove('out'); ttl.classList.add('in'); void ttl.offsetWidth; ttl.classList.remove('in'); }, 260);
}
function pickCard(i) {
  if (i === reel.on) return; if (reel.on >= 0) sound.ui('card'); reel.on = i; bigN.textContent = String(i + 1).padStart(2, '0');
  cards.forEach((c, k) => {
    const v = c.querySelector('video'), near = Math.abs(k - i) <= 1; c.classList.toggle('on', k === i);
    if (near && !v.src) { v.src = M(v.dataset.src); v.preload = 'auto'; }
    if (k === i && !still) v.play().catch(() => { }); else v.pause();
  });
  caption(cards[i]);
  /* the room behind the row takes the colour of the film in front */
  const img = amb[ambK = 1 - ambK]; img.src = cards[i].querySelector('video').poster; img.classList.add('on'); amb[1 - ambK].classList.remove('on');
}
function reelFrame(y, time) {
  if (narrow.matches || y < watchTop - vh || y > watchTop + reel.h) { if (reel.on >= 0 && (y < watchTop - vh || y > watchTop + reel.h)) { cards[reel.on].querySelector('video').pause(); reel.on = -1; } return; }
  const p = reel.shift ? clamp((y - watchTop) / Math.max(1, reel.h - vh)) : 0, x = p * reel.shift;
  /* cards lean with the speed of the scroll and settle when it stops */
  const dt = Math.max(1, time - reel.lt), vel = (x - reel.lx) / dt; reel.lt = time; reel.lx = x;
  reel.sk += (clamp(-vel * 2.2, -7, 7) - reel.sk) * .12; if (Math.abs(reel.sk) < .01) reel.sk = 0;
  if (Math.abs(x - reel.x) < .05 && !reel.sk) return; reel.x = x;
  track.style.transform = `translate3d(${(-x).toFixed(1)}px,0,0)`; prog.style.setProperty('--p', p.toFixed(4));
  const c = innerWidth / 2 + x; let b = 0;
  reel.mid.forEach((m, k) => {
    const d = (m - c) / (innerWidth * .5), a = Math.abs(d), card = cards[k];
    if (Math.abs(m - c) < Math.abs(reel.mid[b] - c)) b = k;
    if (still) return;
    card.style.transform = a > 2.4 ? '' : `translateZ(${(-Math.min(a, 1.6) * 200).toFixed(0)}px) rotateY(${(-Math.max(-1.4, Math.min(1.4, d)) * 17).toFixed(2)}deg) skewX(${reel.sk.toFixed(2)}deg)`;
    card.style.setProperty('--dim', Math.min(.66, a * .6).toFixed(3));
  });
  pickCard(b);
}
track.addEventListener('scroll', () => { const c = track.scrollLeft + track.clientWidth / 2; let b = 0; reel.mid.forEach((m, k) => { if (Math.abs(m - c) < Math.abs(reel.mid[b] - c)) b = k; }); pickCard(b); }, { passive: true });
const toCard = i => {
  i = (i + cards.length) % cards.length;
  if (narrow.matches) { track.scrollTo({ left: cards[i].offsetLeft - parseFloat(getComputedStyle(track).paddingLeft), behavior: still ? 'auto' : 'smooth' }); return; }
  const p = clamp((reel.mid[i] - innerWidth / 2) / reel.shift), y = watchTop + p * (reel.h - vh);
  lenis ? lenis.scrollTo(y, { duration: 1.1 }) : scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' });
};
$('#rprev').onclick = () => toCard(Math.max(0, reel.on) - 1); $('#rnext').onclick = () => toCard(Math.max(0, reel.on) + 1);
addEventListener('pointermove', e => { py = e.clientY; }, { passive: true });
const head = $('header');
function loop(time) {
  requestAnimationFrame(loop);
  if (lenis) lenis.raf(time);
  const y = lenis ? lenis.scroll : scrollY;
  const T = filmT(y);
  if (film) { const on = y < watchTop; film.run(on); if (on) film.frame(time, T); }
  /* while the page moves, cards under a resting cursor must not react */
  if (Math.abs(y - lastY) > .5) { if (!root._sc) { root._sc = 1; root.classList.add('scrolling'); } still2 = time; } else if (root._sc && time - still2 > 180) { root._sc = 0; root.classList.remove('scrolling'); }
  /* past the film (also after a reload or a deep link) the words follow the page, not the paused film */
  const ft = film && y < watchTop ? film.t : T;
  if (y !== lastY || film) { words(ft); chrome(y, ft); lastY = y; }
  reelFrame(y, time);
  /* the menu steps out of the way while the Mac screen fills the window; it comes back near the top edge or with the keyboard */
  if (film) { const ft = film.t, q = ft > 2.82 && ft < MAC1 - .13 && py > 110 && !head.contains(document.activeElement); if (q !== root._q) { root._q = q; root.classList.toggle('quiet', q); } }
}
requestAnimationFrame(loop);

/* ---------- arrival: dark room, the city lights come on, then the words ---------- */
const arrive = () => { if (root.classList.contains('ready')) return; root.classList.add('ready'); film && film.start(); };
Promise.race([Promise.all([document.fonts ? document.fonts.ready : 0, new Promise(r => addEventListener('load', r, { once: true }))]), new Promise(r => setTimeout(r, 3500))])
  .then(() => {
    const gate = $('#gate');
    if (navigator.webdriver) return requestAnimationFrame(() => requestAnimationFrame(arrive));
    gate.hidden = false; $('#withsnd').focus({ preventScroll: true }); lenis && lenis.stop();
    const enter = withSound => { if (gate.hidden) return; gate.hidden = true; if (withSound) { flip(); setTimeout(() => sound.pip('hello'), 500); } lenis && lenis.start(); requestAnimationFrame(arrive); };
    $('#withsnd').onclick = () => enter(true); $('#nosnd').onclick = () => enter(false);
  });

/* ---------- moving around ---------- */
const glide = y => lenis ? lenis.scrollTo(y, { duration: 1.9, easing: x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2 }) : scrollTo({ top: y, behavior: still ? 'auto' : 'smooth' });
/* a long jump fades through black instead of flying past every caption */
const cover = $('#cover');
function go(y) {
  const from = lenis ? lenis.scroll : scrollY;
  if (!film || still || Math.abs(y - from) < vh * 3.2) return glide(y);
  cover.style.transition = 'opacity .3s ease'; cover.style.opacity = 1;
  setTimeout(() => {
    lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo(0, y); film.jump(filmT(y));
    requestAnimationFrame(() => requestAnimationFrame(() => { cover.style.transition = 'opacity .7s ease'; cover.style.opacity = 0; }));
  }, 320);
}
const land = { '#bhavishya': .9, '#shield': 2.45, '#hopper': S(4.17) };
const toT = v => { const c = ch.find(c => v >= c.a && v <= c.b); return c ? c.top + (v - c.a) / (c.b - c.a) * c.h : watchTop; };
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const id = a.getAttribute('href'), el = $(id); if (!el) return; e.preventDefault();
  go(film && land[id] ? toT(land[id]) : el.offsetTop); history.replaceState(null, '', id === '#top' ? location.pathname : id);
}));
if (land[location.hash] && film) addEventListener('load', () => setTimeout(() => go(toT(land[location.hash])), 300));

/* keyboard: tabbing into a chapter's controls brings its shot on screen */
[[say.bhavishya, .9], [say.demo, S(3.0)], [say.hopper, S(5.0)]].forEach(([el, v]) => el && el.addEventListener('focusin', () => { if (film && +el.style.opacity < .5) { const y = toT(v); lenis ? lenis.scrollTo(y, { immediate: true }) : scrollTo(0, y); film.jump(v); } }));

/* ---------- Shield demo ---------- */
guard({ caught: () => film && film.flash() });

/* ---------- sound, off until asked ---------- */
const sndB = $('#snd'), flip = () => { const on = sound.toggle(); sndB.setAttribute('aria-pressed', on); return on; };
sndB.onclick = flip;
addEventListener('cue', e => { const [who, n] = e.detail.split(':'); who === 'momo' ? sound.momo(n) : sound.pip(n); });
addEventListener('keydown', e => { if ((e.key === 'm' || e.key === 'M') && !e.metaKey && !e.ctrlKey && !/INPUT|TEXTAREA/.test(document.activeElement.tagName) && root.classList.contains('ready')) flip(); });
/* ---------- colour: five looks to compare, remembered on this browser ---------- */
const looks = $$('#look [data-t]');
const setLook = t => { root.dataset.theme = t; dispatchEvent(new CustomEvent('look', { detail: t })); looks.forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); try { localStorage.setItem('look', t); } catch (e) { } };
let saved = 'night'; try { saved = localStorage.getItem('look') || 'night'; } catch (e) { }
setLook(saved); looks.forEach(b => b.onclick = () => { setLook(b.dataset.t); sound.pip('pop'); });
{ const look = $('#look'); let over = false, tT = 0;
  const tuck = () => { clearTimeout(tT); tT = setTimeout(() => { if (!over && scrollY > 60) look.classList.add('tuck'); }, 900); };
  addEventListener('scroll', () => { if (!over && scrollY > 60) look.classList.add('tuck'); }, { passive: true });
  look.addEventListener('pointerenter', () => { over = true; look.classList.remove('tuck'); });
  look.addEventListener('pointerleave', () => { over = false; tuck(); });
  look.addEventListener('click', e => { if (look.classList.contains('tuck')) { e.preventDefault(); e.stopPropagation(); look.classList.remove('tuck'); tuck(); } }, true);
  look.addEventListener('focusin', () => look.classList.remove('tuck')); look.addEventListener('focusout', tuck); }

/* ---------- buttons lean towards the cursor and press in ---------- */
if (!touch && !still) for (const b of $$('.btn,.badge.go,.line')) {
  let r = null;
  b.addEventListener('pointerenter', () => { r = b.getBoundingClientRect(); });
  b.addEventListener('pointermove', e => { if (!r) r = b.getBoundingClientRect(); const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2); b.style.transform = `translate(${(dx * .14).toFixed(1)}px,${(dy * .22).toFixed(1)}px)${b.classList.contains('press') ? ' scale(.96)' : ''}`; });
  b.addEventListener('pointerleave', () => { r = null; b.classList.remove('press'); b.style.transform = ''; });
  b.addEventListener('pointerdown', () => { b.classList.add('press'); b.style.transform += ' scale(.96)'; });
  b.addEventListener('pointerup', () => { b.classList.remove('press'); b.style.transform = b.style.transform.replace(' scale(.96)', ''); });
}

/* ---------- videos: moving previews, the card grows into the player ---------- */
const dlg = $('#player'), big = $('#player video'), list = $$('.clip'); let cur = null;
$$('.clip video').forEach(v => { v.muted = true; });
for (const c of list) {
  const v = c.querySelector('.v');
  c.addEventListener('pointermove', e => { if (root._sc) return; const r = v.getBoundingClientRect(); v.style.setProperty('--px', clamp(e.clientX - r.left, 30, r.width - 30) + 'px'); v.style.setProperty('--py', clamp(e.clientY - r.top, 30, r.height - 30) + 'px'); });
  c.addEventListener('pointerleave', () => { v.style.removeProperty('--px'); v.style.removeProperty('--py'); });
}
function fill(b) {
  cur = b; big.src = M(b.dataset.play); $('#ptitle').textContent = b.dataset.title; const a = $('#plink'); a.hidden = !b.dataset.link; if (b.dataset.link) a.href = b.dataset.link;
  dlg.classList.toggle('wide', 'wide' in b.dataset); $('#pnext').hidden = !b.classList.contains('clip');
  big.play().catch(() => { });
}
function open(b) {
  const frame = b.querySelector('.v'), show = () => { fill(b); if (!dlg.open) dlg.showModal(); lenis && lenis.stop(); };
  if (document.startViewTransition && frame && !still) {
    frame.style.viewTransitionName = 'clip';
    const tr = document.startViewTransition(() => { frame.style.viewTransitionName = ''; big.style.viewTransitionName = 'clip'; show(); });
    tr.finished.finally(() => { big.style.viewTransitionName = ''; });
  } else show();
}
$$('.clip,[data-play]').forEach(b => b.addEventListener('click', () => open(b)));
$('#pnext').onclick = () => { const i = list.indexOf(cur); fill(list[(i + 1) % list.length]); };
dlg.addEventListener('close', () => { lenis && lenis.start(); big.pause(); big.removeAttribute('src'); big.load(); });
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });

/* ---------- the Mac download, from a phone ---------- */
const mac = /Mac/.test(navigator.platform) && !(navigator.maxTouchPoints > 1);
if (!mac) $$('a[href$=".dmg"]').forEach(a => { const u = a.href; const l = a.querySelector('.lbl'), sm = a.querySelector('small'), bb = a.querySelector('b'); if (l) l.textContent = 'Send link to my Mac'; else if (sm) { sm.textContent = 'Send the link to'; bb.textContent = 'your Mac'; } else a.textContent = 'Send link to my Mac'; a.addEventListener('click', e => { e.preventDefault(); if (navigator.share) navigator.share({ title: 'Bhavishya Shield for Mac', url: u }).catch(() => { }); else location.href = 'mailto:?subject=Bhavishya%20Shield%20for%20Mac&body=' + encodeURIComponent(u); }); });
fetch('https://api.github.com/repos/Adarshagnihotri0/bhavishya-shield/releases/latest').then(r => r.ok ? r.json() : 0).then(j => { if (j && j.tag_name) $('#sver').textContent = 'Version ' + j.tag_name.replace(/^v/, ''); }).catch(() => { });

window.__film = film; window.__go = v => { const y = toT(v); lenis ? lenis.scrollTo(y, { immediate: true }) : scrollTo(0, y); };
