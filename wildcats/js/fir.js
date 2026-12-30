// Firs, one metre high and scaled up in the game: every branch is built of many small sprays (assets/fir.webp, tools/bake/fir.py)
import * as T from 'three';
import { rng, clamp, smooth, lerp } from './world.js';

// branches: how many, wide: reach of the lowest ones, side: pairs of side sprays on each, low: where the crown starts
const LOOK = {
  fir: { seed: 3, wide: .200, low: .085, droop: .42, lift: .34 }, fir2: { seed: 8, wide: .150, low: .045, droop: .62, lift: .50 },
};
export const firWide = n => LOOK[n].wide * 1.22;

function pen() {
  const P = [], N = [], V = [], X = [], I = [];
  const put = (p, n, u, v, a) => { const l = Math.hypot(...n) || 1; P.push(...p); N.push(127 * n[0] / l, 127 * n[1] / l, 127 * n[2] / l, 0); V.push(clamp(u, 0, 1) * 65535, clamp(v, 0, 1) * 65535); X.push(255 * clamp(a, 0, 1), 0, 0, 0); };
  const net = (cols, rows, at) => { const o = P.length / 3; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) at(i / rows, j / cols); for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = o + i * (cols + 1) + j, b = a + cols + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } };
  const done = () => { const g = new T.BufferGeometry(), n = P.length / 3; g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(N), 4, true)); g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(V), 2, true)); g.setAttribute('aX', new T.BufferAttribute(new Uint8Array(X), 4, true)); g.setIndex(new T.BufferAttribute(new (n > 65535 ? Uint32Array : Uint16Array)(I), 1)); return g; };
  return { put, net, done };
}

// k: LOOK, count: branches, full: 2 near, 1 a little further away; reach(h): how far the crown reaches at a height
function crown(g, r, k, count, full, fat = 1) {
  const reach = h => k.wide * Math.pow(Math.max(0, 1 - h), .95) * lerp(.72, 1, smooth(k.low, k.low + .14, h)) + .012;
  // o: where the stem of the spray sits, az/el: where it points, len, roll: how far it lies on its side, sag: how far its tip hangs
  const spray = (o, az, el, len, roll, sag, cols, rows, wide = 1) => {
    const t = r() * 4 | 0, u0 = (t & 1) * .25, v0 = (t >> 1) * .5, m = r() < .5 ? 1 : -1, w = len * .42 * wide, s = Math.sin(az), c = Math.cos(az), ce = Math.cos(el), se = Math.sin(el), cr = Math.cos(roll), sr = Math.sin(roll), jx = (r() - .5) * .5, jz = (r() - .5) * .5, sh = .86 + r() * .28;
    g.net(cols, rows, (i, j) => {
      const e = (j - .5) * 2, q = e * w, roof = -Math.abs(e) * w * .20, d = len * i, y = -sag * len * i * i, a = q * cr - roof * sr, b = q * sr + roof * cr;
      const p = [o[0] + s * (d * ce - b * se) + c * a, o[1] + d * se + b * ce + y, o[2] + c * (d * ce - b * se) - s * a], R = Math.hypot(p[0], p[2]), h = p[1];
      const ao = (.02 + .98 * smooth(.22, 1.0, R / reach(Math.min(h, .97)))) * sh * (.74 + .26 * smooth(0, .5, h)), l = R || 1;
      g.put(p, [p[0] / l * .8 + s * .15 + jx, .62, p[2] / l * .8 + c * .15 + jz], u0 + .003 + .245 * i, v0 + .25 + .245 * e * m, ao);
    });
  };
  let az = r() * 6; for (let i = 0; i < count; i++) {
    const q = (i + r() * .8) / count, h = lerp(k.low, .965, Math.pow(q, .92)), L = reach(h) * (.62 + r() * .56), up = lerp(-.02, .95, h * h) + (r() - .5) * .16, dr = k.droop * (1 - h), li = k.lift * (1 - h); az += 2.4 + (r() - .5) * .7;
    const s = Math.sin(az), c = Math.cos(az), at = t => [s * L * t, h + L * (Math.tan(up) * t - dr * t + li * t * t), c * L * t], el = t => Math.atan(Math.tan(up) - dr + 2 * li * t), f = (a, b) => a + r() * (b - a);
    if (full > 1) {
      for (const t of [.12, .33, .55, .74]) for (const d of [-1, 1]) { const n = Math.min(L * lerp(.56, .34, t) * f(.8, 1.25) + .012, .115); if (h > .86 && t < .3) continue; spray(at(t + f(-.05, .05)), az + d * f(.62, 1.0), el(t) - f(.02, .26), n * fat, d * f(-.15, .55), f(.05, .30), 2, 1); }
      spray(at(.46), az, el(.72), L * .60 * fat, f(-.2, .2), 0, 2, 2);
      for (const t of [.26, .62]) spray(at(t), az + f(-.35, .35), el(t) - f(.35, .75), L * f(.32, .44) * fat, (r() < .5 ? -1 : 1) * f(.9, 1.35), f(.1, .3), 2, 1, .8);
    } else {
      spray(at(.02), az, el(.55), L * 1.06, f(-.3, .3), .02, 2, 1, 1.2); for (const d of [-1, 1]) spray(at(.30), az + d * f(.5, .8), el(.4) - .12, L * .72, d * f(.1, .5), .2, 2, 1, 1.2);
      spray(at(.2), az + f(-.2, .2), el(.4) - .35, L * .72, (r() < .5 ? -1 : 1) * f(.95, 1.3), .1, 1, 1, .7);
    }
  }
  for (let i = 0; i < (full > 1 ? 7 : 4); i++) spray([0, .90 + .012 * i, 0], az + i * 2.4, 1.15 + .05 * i, .055 + r() * .02, 0, 0, 2, 1, .7); // the shoot at the top
}

export function fir(name, near) {
  const k = LOOK[name], g = pen(), t = pen(), S = near ? 11 : 6, R = near ? 12 : 5; crown(g, rng(k.seed * 131 + 7), k, near ? 190 : 136, near ? 2 : 1);
  const r = rng(k.seed * 17), w = [r() * 6, r() * 6]; t.net(S, R, (i, j) => { const h = i * i * .92 + i * .08, a = j * 6.28319, d = (.0118 * Math.pow(1 - h, .85) + .0008) * (1 + .75 * Math.exp(-h * 60) * (1 + .35 * Math.sin(a * 5 + w[0]))), b = .004 * Math.sin(h * 7 + w[1]) * h; t.put([Math.sin(a) * d + b, h * .985, Math.cos(a) * d], [Math.sin(a), .05, Math.cos(a)], j, h, lerp(.95, .12, smooth(.0, k.low + .10, h))); });
  return { leaves: g.done(), trunk: t.done() };
}

// a young fir for the undergrowth, its stem included
export function sapling(seed, fine) {
  const g = pen(), k = { wide: .44, low: .05, droop: .30, lift: .34 }; crown(g, rng(seed * 7919), k, fine ? 38 : 22, fine ? 2 : 1, 1.05);
  g.net(fine ? 5 : 3, 1, (t, j) => { const a = j * 6.283, d = lerp(.0135, .002, t); g.put([Math.sin(a) * d, t * .95, Math.cos(a) * d], [Math.sin(a), .1, Math.cos(a)], .004 + .02 * t, .25, .35 + .3 * t); }); return g.done();
}
