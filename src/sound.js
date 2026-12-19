/* Rain at the window, a far-off city, Pip's and Momo's own sounds and quiet interface ticks. Off until someone asks for it. */
import { media as M } from './util.js';
let ctx, master, city, on = false;

function noise(seconds, brown) {
  const n = ctx.sampleRate * seconds, b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + .02 * w) / 1.02; d[i] = last * 3.2; } else d[i] = w; }
    for (let i = 0, f = ctx.sampleRate * .25; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - Math.floor(f) + i] * (1 - k); }
  }
  const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopEnd = seconds - .25; return s;
}
const filter = (type, f, q = .6) => { const x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };
const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };

function build() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = gain(0); master.connect(ctx.destination);
  const far = noise(9, true), f1 = filter('lowpass', 240); city = gain(.2);
  far.connect(f1).connect(city).connect(master); far.start();
  const r = ctx.createBufferSource(); r.buffer = rainLoop(9); r.loop = true;
  const warm = filter('lowpass', 5200, .4), body = filter('highshelf', 2400), rg = gain(.55); body.gain.value = -5;
  r.connect(warm).connect(body).connect(rg).connect(master); r.start();
  /* the shower comes and goes a little, like wind pushing it at the window */
  const gust = ctx.createOscillator(), gd = gain(.12); gust.frequency.value = .07; gust.connect(gd).connect(rg.gain); gust.start();
  loadMomo();
}
/* rain heard from inside: a soft roar and a fine crackle of drops landing on glass, each one a tiny decaying burst */
function rainLoop(sec) {
  const sr = ctx.sampleRate, n = Math.floor(sr * sec), b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c); let b0 = 0, b1 = 0, b2 = 0, lo = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; b0 = .99765 * b0 + w * .099; b1 = .963 * b1 + w * .2965; b2 = .57 * b2 + w * 1.0526; lo += (b0 + b1 + b2 + w * .1848 - lo) * .18; d[i] = lo * .05; }
    const drops = Math.floor(sec * 900);
    for (let k = 0; k < drops; k++) {
      const at = Math.floor(Math.random() * n), big = Math.random() < .04, amp = (big ? .16 : .045) * (.25 + Math.pow(Math.random(), 2.2)), len = Math.floor(sr * (big ? .012 : .0035) * (.5 + Math.random()));
      const tone = .25 + Math.random() * .6; let y = 0, prev = 0;
      for (let j = 0; j < len; j++) { const w = Math.random() * 2 - 1; y += (w - y) * tone; const v = (y - prev) * Math.exp(-j / (len * .22)); prev = y; d[(at + j) % n] += v * amp; }
    }
    let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= .7 / m;
    const f = Math.floor(sr * .3); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * k + d[n - f + i] * (1 - k); }
  }
  return b;
}
/* Momo, Bhavishya's buddy: his own recorded sounds from the app */
const momoBank = {};
function loadMomo() { for (const n of ['hello', 'pop', 'boing', 'whoosh', 'giggle', 'thud', 'yawn', 'dizzy']) fetch(M('momo/' + n + '.mp3')).then(r => r.arrayBuffer()).then(a => ctx.decodeAudioData(a)).then(x => { momoBank[n] = x; }).catch(() => { }); }
function momo(n, vol = .5) { if (!on || !ctx || !momoBank[n]) return; const s = ctx.createBufferSource(), g = gain(vol); s.buffer = momoBank[n]; s.connect(g).connect(master); s.start(); }
/* small, quiet interface sounds: a tick under the finger, a soft wooden notch as each line of the film arrives */
let lastUi = 0;
function ui(kind) {
  if (!on || !ctx) return; const now = ctx.currentTime; if (kind === 'hover' && now - lastUi < .07) return; lastUi = now;
  const o = ctx.createOscillator(), g = gain(0), t = now + .005, f = kind === 'notch' ? 300 : kind === 'card' ? 520 : 1900;
  o.type = kind === 'hover' ? 'sine' : 'triangle'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (kind === 'notch' ? .78 : .86), t + .05);
  const v = kind === 'hover' ? .012 : kind === 'notch' ? .05 : .035, len = kind === 'notch' ? .12 : .05;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  const lp = filter('lowpass', kind === 'notch' ? 1200 : 4000); o.connect(g).connect(lp).connect(master); o.start(t); o.stop(t + len + .02);
}
function blip(f, len, vol, to = f * .7) {
  if (!on || !ctx) return; const o = ctx.createOscillator(), g = gain(0), t = ctx.currentTime, p = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1);
  if (p.pan) p.pan.value = Math.random() * 1.4 - .7; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(p).connect(master); o.start(t); o.stop(t + len + .02);
}
/* Pip's own sounds, the same recipes as in Bhavishya Shield (buddy.js): soft synthesized tones through a gentle low-pass */
let pipOut;
function tone(f, t, dur, { type = 'sine', g = .15, a = .008, to = null, dest = null } = {}) {
  const o = ctx.createOscillator(), v = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + Math.min(dur * .6, .18));
  v.gain.setValueAtTime(.0001, t); v.gain.exponentialRampToValueAtTime(g, t + a); v.gain.exponentialRampToValueAtTime(.0001, t + dur);
  o.connect(v); v.connect(dest || pipOut); o.start(t); o.stop(t + dur + .05);
}
const bell = (f, t, dur, g) => { tone(f, t, dur, { g }); tone(f * 2.76, t, dur * .3, { g: g * .15 }); };
const lp = f => { const x = ctx.createBiquadFilter(); x.type = 'lowpass'; x.frequency.value = f; x.connect(pipOut); return x; };
function pip(kind) {
  if (!on || !ctx) return;
  if (!pipOut) { const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 4800; pipOut = ctx.createGain(); pipOut.gain.value = 1.15; pipOut.connect(soft); soft.connect(master); }
  const t = ctx.currentTime + .02;
  switch (kind) {
    case 'alert': { const w = lp(1500); [[0, 1], [1.05, .45]].forEach(([d, k]) => { tone(440, t + d, .55, { type: 'triangle', g: .26 * k, a: .02, dest: w }); tone(659.25, t + d + .17, .75, { type: 'triangle', g: .24 * k, a: .02, dest: w }); }); break; }
    case 'warn': bell(987.8, t, .45, .12); bell(784, t + .16, .6, .1); break;
    case 'block': { const w = lp(900); [[0, 220], [.2, 164.8]].forEach(([d, f]) => tone(f, t + d, .32, { type: 'triangle', g: .3, a: .006, to: f * .85, dest: w })); break; }
    case 'knock': [0, .16].forEach(d => tone(523.25, t + d, .22, { type: 'triangle', g: .16, to: 392 })); break;
    case 'ok': [1046.5, 1318.5, 1568, 2093].forEach((f, i) => bell(f, t + i * .075, .55, .11)); break;
    case 'info': bell(1318.5, t, .5, .11); bell(1975.5, t + .12, .6, .09); break;
    case 'hello': tone(784, t, .2, { g: .09, to: 1175 }); bell(1568, t + .17, .45, .06); break;
    case 'boop': tone(620, t, .15, { g: .16, to: 990 }); break;
    case 'giggle': [0, .09, .18].forEach((d, i) => tone(880 + i * 110, t + d, .1, { g: .1, to: 1200 + i * 120 })); break;
    case 'grumble': [0, .16].forEach((d, i) => tone(196 - i * 30, t + d, .26, { type: 'triangle', g: .12, to: 150 - i * 20 })); break;
    case 'tink': tone(1680, t, .05, { g: .04, to: 1500 }); break;
    case 'clack': tone(392, t, .05, { type: 'triangle', g: .1, to: 300 }); tone(1240, t + .01, .03, { g: .02, to: 980 }); break;
    case 'rattle': [0, .045, .09, .135].forEach((d, i) => tone(i % 2 ? 1500 : 1320, t + d, .03, { g: .02, to: 1200 })); break;
    case 'clatter': [0, .11, .19, .3].forEach((d, i) => tone([330, 262, 392, 220][i], t + d, .09, { type: 'triangle', g: .12 * (1 - i * .18), to: [250, 200, 300, 170][i] })); break;
    case 'bonk': { const w = lp(1100); tone(196, t, .16, { type: 'triangle', g: .12, a: .003, to: 150, dest: w }); bell(2093, t + .06, .5, .035); break; }
    case 'pop': tone(760, t, .07, { type: 'triangle', g: .06, a: .002, to: 240 }); break;
    case 'whee': tone(480, t, .42, { g: .045, a: .04, to: 1050 }); break;
  }
}
export const sound = {
  toggle() { if (!ctx) build(); on = !on; ctx.resume(); master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, on ? .6 : .15); return on; },
  power(v) { if (ctx) city.gain.setTargetAtTime(v ? .34 : .03, ctx.currentTime, v ? .8 : .25); },
  pip, momo, ui, send() { pip('info'); }, hop() { blip(700, .12, .035, 900); },
  done() { pip('ok'); }, stop() { pip('alert'); }, warn() { pip('warn'); }, tick() { pip('pop'); }
};
document.addEventListener('visibilitychange', () => { if (ctx && on) document.hidden ? ctx.suspend() : ctx.resume(); });
