/* A far-off city hum and the small interface sounds, made in the browser. Off until someone asks for it. */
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
  const far = noise(9, true), f1 = filter('lowpass', 240); city = gain(.34);
  far.connect(f1).connect(city).connect(master); far.start();
}
function blip(f, len, vol, to = f * .7) {
  if (!on || !ctx) return; const o = ctx.createOscillator(), g = gain(0), t = ctx.currentTime, p = ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1);
  if (p.pan) p.pan.value = Math.random() * 1.4 - .7; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(p).connect(master); o.start(t); o.stop(t + len + .02);
}
export const sound = {
  toggle() { if (!ctx) build(); on = !on; ctx.resume(); master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, on ? .6 : .15); return on; },
  power(v) { if (ctx) city.gain.setTargetAtTime(v ? .34 : .03, ctx.currentTime, v ? .8 : .25); },
  send() { blip(520, .16, .05, 780); }, hop() { blip(700, .12, .035, 900); },
  done() { blip(660, .3, .05, 660); setTimeout(() => blip(990, .5, .045, 990), 110); },
  stop() { blip(210, .22, .12, 120); }, tick() { blip(1500, .03, .02, 1300); }
};
document.addEventListener('visibilitychange', () => { if (ctx && on) document.hidden ? ctx.suspend() : ctx.resume(); });
