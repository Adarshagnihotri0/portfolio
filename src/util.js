export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const touch = matchMedia('(pointer: coarse)').matches;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = x => { x = clamp(x); return x * x * (3 - 2 * x); };
/* 0 before a, 1 after b, soft in between */
export const ramp = (x, a, b) => ease((x - a) / (b - a));
export const media = p => (window.MEDIA || (q => 'media/' + q))(p);

/* One smooth curve through [x, y] points. It never overshoots and never stops dead at a point. */
export function curve(points) {
  const x = points.map(p => p[0]), y = points.map(p => p[1]), n = x.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d[i] = (y[i + 1] - y[i]) / (x[i + 1] - x[i]);
  for (let i = 1; i < n - 1; i++) if (d[i - 1] * d[i] > 0) {
    const a = x[i] - x[i - 1], b = x[i + 1] - x[i];
    m[i] = 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]);
  }
  return q => {
    if (q <= x[0]) return y[0]; if (q >= x[n - 1]) return y[n - 1];
    let i = 0; while (i < n - 2 && q > x[i + 1]) i++;
    const h = x[i + 1] - x[i], u = clamp((q - x[i]) / h), u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * y[i] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * y[i + 1] + (u3 - u2) * h * m[i + 1];
  };
}

/* Film time. Two chapters were added after the film was first written:
   the Mac chapter at 2.68 (D long) and the Hopper recording at old time 4.56 (E long).
   old(t) gives the time the rest of the film was written in; it simply waits while an added chapter plays.
   S(x) moves an old time to where it now sits. */
export const D = 3.35, E = 1.6;
export const MAC0 = 2.68, MAC1 = MAC0 + D;
export const HOP_OLD = 4.56, HOP0 = HOP_OLD + D, HOP1 = HOP0 + E;
export const old = t => t < MAC0 ? t : t < MAC1 ? MAC0 : t < HOP0 ? t - D : t < HOP1 ? HOP_OLD : t - D - E;
export const S = x => x < MAC0 ? x : x < HOP_OLD ? x + D : x + D + E;
export const END = S(5.7);
