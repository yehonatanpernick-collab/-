// Everything that grows or lies on the land: trees, boulders, fallen trunks, and the small plants and stones around the cat.
// The shapes are photo scans made light by tools/bake: every world loads one pack of trees and one of small plants.
import * as T from 'three';
import { U, patch, rng, clamp, smooth, lerp } from './world.js';

const TL = new T.TextureLoader();
const bytes = s => { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; };
// one packed shape (tools/bake/pack.py) -> geometry. aX: sky seen (0..1), -, -, kind
function shape(d) {
  const b = bytes(d.d), B = b.buffer, o = b.byteOffset, n = d.n, P = new Int16Array(B, o, n * 4), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) p[i * 3 + k] = d.c[k] + d.h[k] * P[i * 4 + k] / 32767;
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(B, o + n * 8, n * 4), 4, true)); g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(B, o + n * 12, n * 2), 2, true)); g.setAttribute('aX', new T.BufferAttribute(new Uint8Array(B, o + n * 16, n * 4), 4, true)); g.setIndex(new T.BufferAttribute(new Uint16Array(B, o + n * 20, d.i), 1)); return g;
}
// a model that came without baked sky light: darker towards the ground and the stem
function dress(g, ao = p => 1, uv) { const P = g.attributes.position, n = P.count, X = new Uint8Array(n * 4); for (let i = 0; i < n; i++) X[i * 4] = 255 * clamp(ao(P.getX(i), P.getY(i), P.getZ(i)), 0, 1); g.setAttribute('aX', new T.BufferAttribute(X, 4, true)); if (uv) { const u = g.attributes.uv, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = uv[0] + uv[2] * u.getX(i); a[i * 2 + 1] = uv[1] + uv[3] * u.getY(i); } g.setAttribute('uv', new T.BufferAttribute(a, 2)); } return g; }
// Every spray of a crown learns where its middle is (aX: sky seen, height, x, z), so that one which hides the cat can draw back as a whole.
// g.spray: do the sprays grow right from the trunk, and how far does one reach on the average
function sprays(g) {
  if (g.spray) return; const P = g.attributes.position, X = g.attributes.aX, I = g.index?.array, n = P.count, up = new Uint32Array(n), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, q = v => Math.round(255 * clamp(v, 0, 1));
  for (let i = 0; i < n; i++) up[i] = i; for (let i = 0, m = I ? I.length : n; i < m; i += 3) { const a = top(I ? I[i] : i); for (const j of [i + 1, i + 2]) up[top(I ? I[j] : j)] = a; }
  const S = new Float32Array(n * 5); for (let i = 0; i < n; i++) { const r = top(i) * 5; S[r] += P.getX(i); S[r + 1] += P.getY(i); S[r + 2] += P.getZ(i); S[r + 3]++; }
  let len = 0, rim = 0, c = 0; for (let i = 0; i < n; i++) { const r = top(i) * 5, k = S[r + 3], x = S[r] / k, y = S[r + 1] / k, z = S[r + 2] / k, h = Math.hypot(P.getX(i), P.getZ(i)); X.array.set([q(y / 1.1), q(x / 2 + .5), q(z / 2 + .5)], i * 4 + 1); len += Math.hypot(P.getX(i) - x, P.getY(i) - y, P.getZ(i) - z); if (h < .03) S[r + 4] = 1; }
  for (let i = 0; i < n; i++) if (up[i] === i) { c++; rim += S[i * 5 + 4]; } g.spray = [rim / c > .5 ? 1 : 0, len / n * 1.25]; X.needsUpdate = true;
}
// a young fir, one metre high: rings of branches around a thin stem, every branch made of two sprays that lie across each other (pictures of tr_fir, the outer part of a branch)
// the fallen trunk: its underside is made level, so that it lies on the ground over its whole length, and its rough skin gets one soft, rounded shade
function lay(g) {
  const P = g.attributes.position, N = g.attributes.normal, n = P.count, X = [], out = []; for (let i = 0; i < n; i++) { P.setY(i, Math.max(P.getY(i) - .088 * (P.getX(i) + .2), -.03)); X.push([P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)]); }
  for (const a of X) { let x = 0, y = 0, z = 0; for (const b of X) { const d = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; if (d < .0049 && a[3] * b[3] + a[4] * b[4] + a[5] * b[5] > -.2) { const w = 1 - d / .0049; x += b[3] * w; y += b[4] * w; z += b[5] * w; } } const l = Math.hypot(x, y, z) || 1; x = x / l * .8 + a[3] * .2; y = y / l * .8 + a[4] * .2; z = z / l * .8 + a[5] * .2; const m = Math.hypot(x, y, z) || 1; out.push([x / m, y / m, z / m]); }
  out.forEach((v, i) => N.setXYZ(i, ...v)); P.needsUpdate = N.needsUpdate = true;
}
function sapling(seed, fine) {
  const r = rng(seed * 7919), P = [], N = [], V = [], X = [], I = [], put = (x, y, z, u, v, nx, ny, nz, a) => { const l = Math.hypot(nx, ny, nz) || 1; P.push(x, y, z); N.push(127 * nx / l, 127 * ny / l, 127 * nz / l, 0); V.push(u * 65535, v * 65535); X.push(255 * clamp(a, 0, 1), 0, 0, 0); };
  const net = (cols, rows, at) => { const o = P.length / 3; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) at(i / rows, j / cols); for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = o + i * (cols + 1) + j, b = a + cols + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } };
  // len: how far it reaches, up: how steep it starts, sag: how far the tip hangs, wide: half its width, roll: how far it lies on its side
  const spray = (h, az, len, up, sag, wide, roll) => {
    const s = Math.sin(az), c = Math.cos(az), p = r() < .5 ? .474 : .970, m = r() < .5 ? 1 : -1, C = Math.cos(up), S = Math.sin(up), cr = Math.cos(roll), sr = Math.sin(roll);
    net(2, fine ? 3 : 1, (t, j) => { const w = (j - .5) * 2, d = len * C * t + .004, y = h + len * S * t - sag * len * t * t, k = w * len * wide, q = k * cr, e = k * sr * C - Math.abs(k) * .16; put(s * (d - k * sr * S) + c * q, y + e, c * (d - k * sr * S) - s * q, p - .275 * (1 - t), .225 + w * m * .222, s * .75 + c * w * .25, .75, c * .75 - s * w * .25, .20 + .80 * smooth(.0, .8, t) * (.7 + .3 * h)); });
  };
  const rings = fine ? 11 : 9; let az = r() * 6; for (let i = 0; i < rings; i++) {
    const q = i / rings, h = .055 + .86 * q ** .95, n = fine ? i > 7 ? 4 : 5 : i > 5 ? 3 : 4; az += 1.1; for (let b = 0; b < n; b++) { if (r() < .06) continue; const l = (.36 * (1 - q) ** .9 + (fine ? .05 : .07)) * (.74 + r() * .44), a = az + (b + (r() - .5) * .55) / n * 6.283, u = lerp(.02, .85, q) + (r() - .5) * .22, g = .30 * (1 - q), o = .25 + r() * .35, y = h + (r() - .5) * .05; spray(y, a, l, u, g, fine ? .40 : .46, fine ? o : o * (b & 1 ? 1 : -1)); if (fine) spray(y + .008, a + (r() - .5) * .3, l * .86, u + .12, g, .40, -o); }
  }
  for (const k of fine ? [0, 1, 2] : [0, 1]) spray(.86, az + k * 2.1, .16, 1.5, 0, .20, 0); // the shoot at the top
  if (fine) net(5, 1, (t, j) => { const a = j * 6.283, d = lerp(.0135, .002, t); put(Math.sin(a) * d, t * .95, Math.cos(a) * d, .012 + .05 * t, .2475 + .002 * Math.sin(a), Math.sin(a), .1, Math.cos(a), .35 + .3 * t); });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(N), 4, true)); g.setAttribute('uv', new T.BufferAttribute(new Uint16Array(V), 2, true)); g.setAttribute('aX', new T.BufferAttribute(new Uint8Array(X), 4, true)); g.setIndex(new T.BufferAttribute(new Uint16Array(I), 1)); return g;
}

// ---------- what stands in every world ----------
// kits: tree kinds. px: metres one bark picture covers, leaf: colour of the foliage and how dark it is deep inside, glow: light through the leaves
const KITS = {
  fir: { pack: 'tr_fir', id: 'fir', bark: 'bk_fir', px: 1.1, leaf: [.72, .80, .92, .26], glow: .35, wood: [1.25, 1.15, 1.1], crown: [.48, .50] },
  fir2: { pack: 'tr_fir', id: 'fir2', bark: 'bk_fir', px: 1.1, leaf: [.78, .88, .92, .26], glow: .4, wood: [1.25, 1.15, 1.1], crown: [.46, .50] },
  canopy: { pack: 'tr_canopy', id: 'canopy', bark: 'bk_canopy', px: 1.7, leaf: [.74, 1.04, .62, .18], glow: 1, wood: [1.75, 2.0, 1.95] },
  broad: { pack: 'tr_broad', id: 'broad', bark: 'bk_broad', px: 1.5, leaf: [1.0, 1.14, .72, .18], glow: 1, wood: [1.0, 1.0, .92] },
  karoo: { pack: 'tr_broad', id: 'broad', bark: 'bk_broad', px: .7, leaf: [1.35, 1.02, .82, .30], glow: .8, wood: [1.7, 1.6, 1.5] },
  salt: { pack: 'pl_dry', plant: 'salt', leaf: [1.55, 1.50, 1.45, .55], glow: .7, crown: [.5, .5] },
  acacia: { old: 'acacia', leaf: [1.05, 1.02, .92, .5], glow: .6, full: 1.1 }, palm: { old: 'palm', leaf: [.95, 1.05, .85, .45], glow: .8, full: .5 },
};
const MEAN = { bk_fir: [.065, .055, .040], bk_canopy: [.072, .045, .022], bk_broad: [.177, .137, .106], acacia: [.30, .21, .17], palm: [.106, .132, .066] }; // average colour of every bark, for the far trees
const STAND = { cold: ['fir', 'fir2'], dry: ['acacia', 'karoo', 'salt'], jungle: ['canopy', 'broad', 'palm'] };
const ROCKS = { cold: ['b3', 'b6', 'b1', 'r9'], dry: ['b2', 'b4', 'b5', 'b6'], jungle: ['b3', 'b5', 'b6', 'r9'] };
const four = n => [0, 1, 2, 3].map(i => `${n}_${i}`), STONES = [0, 1, 2, 3, 4].map(i => 'stone_' + i);
// small things around the cat. v: shapes, g: metres between places, R: how far they reach, s: size, near: metres with the finer shape,
// tint: colour (rgb) and how much of the picture's own colour stays, flex/glow: wind and light through leaves, tilt: follows the slope, p: how likely (m: the ground there)
const COVER = {
  cold: [
    { v: four('tuft'), w: [.16, .24, .30, .30], g: .58, R: 30, s: [1.0, 2.0], near: 8, tint: [3.15, 2.58, 1.80, .20], flex: 1, glow: .45, frost: .5, tilt: .5, p: (m, b) => b.grass * (smooth(1.02, .55, m.deep) * smooth(.22, .60, m.grass) * m.clump * 1.1 + .16 * smooth(.56, .70, m.n1) * m.clump * smooth(.5, .2, m.slope)) },
    { v: ['bunch_0', 'bunch_1', 'bunch_2'], g: 1.5, R: 52, s: [.9, 1.9], near: 12, tint: [.98, .83, .61, .25], flex: .8, glow: .45, frost: .5, tilt: .3, hide: .9, p: (m, b) => b.grass * (.05 + .62 * smooth(1.10, .62, m.deep) * smooth(.30, .62, m.grass) * smooth(.35, .62, m.n1) + .22 * smooth(.55, .70, m.n1) * m.clump) },
    { v: ['heath_0', 'heath_1', 'heath_2'], g: 2.1, R: 56, s: [.55, 1.25], near: 13, tint: [1.0, .92, .85, .7], flex: .25, glow: .4, frost: .8, tilt: .4, p: (m, b) => .55 * smooth(1.05, .62, m.deep) * smooth(.45, .70, m.n2) * (1 - smooth(.7, 1, m.slope)) },
    { v: four('twig'), g: 5.4, R: 92, s: [.55, 1.35], near: 20, tint: [3.3, 1.95, 1.05, .15], flex: .12, glow: .2, frost: .9, cast: 1, hide: .6, p: (m, b) => (.10 + .40 * smooth(.42, .68, m.n1)) * (1 - smooth(.5, .85, m.slope)) * (b.lake === null ? .6 : 1) },
    { v: ['young_0', 'young_1', 'young_2'], kit: 'fir', g: 6.6, R: 96, s: [.5, 2.2], near: 22, tint: [.80, .90, 1.0, 1], flex: .10, glow: .4, frost: .9, cast: 1, hide: .5, p: (m, b) => (.06 + .6 * smooth(.02, .30, m.wood)) * (1 - smooth(.6, .9, m.slope)) * Math.min(1, b.trees * 2) },
    { m: 'rock', v: STONES, g: .72, R: 24, s: [.8, 3.0], near: 7, tilt: .8, sink: .015, p: (m, b) => .75 * smooth(.92, .50, m.deep) * (1.1 - smooth(.35, .7, m.grass)) },
    { m: 'rock', v: four('rock'), g: 2.3, R: 62, s: [.16, .62], near: 12, tilt: .7, sink: .06, cast: 1, p: (m, b) => .06 + .5 * smooth(1.0, .55, m.deep) * (1.1 - smooth(.35, .7, m.grass)) },
    { v: ['stick_0', 'stick_1', 'stick_2'], g: 3.4, R: 40, s: [.7, 1.4], near: 10, tint: [1.1, 1.05, 1, 1], flex: 0, glow: 0, frost: .7, tilt: 1, sink: -.05, p: (m, b) => .6 * smooth(.10, .45, m.wood) },
  ],
  dry: [
    { v: four('tuft'), w: [.22, .30, .24, .24], g: .66, R: 34, s: [1.1, 2.2], near: 8, tint: [3.70, 2.95, 1.95, .25], flex: 1, glow: .45, tilt: .5, p: (m, b) => b.grass * (b.desert === 2 ? .10 * smooth(.45, .7, m.n1) : (.22 + .90 * smooth(.28, .58, m.n1 * .6 + m.flow * .7)) * (1 - smooth(.45, .75, m.slope)) * m.clump) },
    { v: ['bunch_0', 'bunch_1', 'bunch_2'], g: 1.7, R: 74, s: [1.0, 2.3], near: 13, tint: [1.30, 1.06, .74, .30], flex: .8, glow: .45, tilt: .3, hide: 1, p: (m, b) => b.grass * (b.desert === 2 ? .10 * smooth(.50, .7, m.n1) : (.16 + .80 * smooth(.30, .60, m.n1 * .5 + m.flow * .8)) * (1 - smooth(.5, .8, m.slope))) },
    { v: ['heath_0', 'heath_1', 'heath_2'], g: 2.6, R: 64, s: [.6, 1.5], near: 13, tint: [1.9, 1.75, 1.5, .8], flex: .2, glow: .4, tilt: .4, p: (m, b) => (b.desert === 2 ? .02 : .42) * smooth(.34, .60, m.n2 * .6 + m.flow * .6) * (1 - smooth(.6, .95, m.slope)) },
    { v: ['otho_0', 'otho_1', 'otho_2'], g: 4.6, R: 84, s: [.5, 1.05], near: 18, tint: [1.05, 1.08, 1.0, 1], flex: .10, glow: .4, cast: 1, hide: .5, p: (m, b) => (b.desert === 2 ? .03 : .30) * smooth(.42, .7, m.n1) * (1 - smooth(.6, .95, m.slope)) },
    { v: ['bush'], g: 4.6, R: 100, s: [.45, 1.0], flat: .52, sink: .10, near: 22, tint: [1.15, 1.15, 1.1, .85], flex: .12, glow: .8, cast: 1, hide: .7, p: (m, b) => (b.desert === 2 ? 0 : .42) * smooth(.42, .66, m.flow * .8 + m.n2 * .4) * (1 - smooth(.5, .8, m.slope)) },
    { m: 'rock', v: STONES, g: .66, R: 26, s: [.8, 3.2], near: 7, tilt: .8, sink: .015, p: (m, b) => (b.desert === 2 ? 0 : 1) * (.05 + .8 * smooth(.95, .45, m.deep)) },
    { m: 'rock', v: four('rock'), g: 2.1, R: 70, s: [.16, .75], near: 12, tilt: .7, sink: .06, cast: 1, p: (m, b) => (b.desert === 2 ? 0 : 1) * (.03 + .55 * smooth(.95, .45, m.deep)) * (.4 + .6 * smooth(.4, .65, m.n2)) },
    { v: ['stick_0', 'stick_1', 'stick_2'], g: 5.2, R: 44, s: [.7, 1.5], near: 10, tint: [2.0, 1.85, 1.7, .8], flex: 0, glow: 0, tilt: 1, sink: -.05, p: (m, b) => .10 + .5 * smooth(.05, .3, m.wood) },
  ],
  jungle: [
    { v: ['fern_0', 'fern_1', 'fern_2', 'fern_3'], w: [.32, .32, .18, .18], g: .96, R: 46, s: [.8, 2.0], near: 9, tint: [1.0, 1.15, .9, 1], flex: .45, glow: 1, tilt: .5, hide: .45, p: (m, b) => b.plants * (.18 + .82 * smooth(.32, .60, m.n1 * .55 + m.n2 * .5)) * (1 - smooth(.7, 1.1, m.slope)) },
    { v: ['sorr_0', 'sorr_1', 'sorr_2', 'sorr_3', 'sorr_4'], g: .50, R: 17, s: [1.7, 3.6], near: 6, tint: [.85, 1.05, .75, 1], flex: .7, glow: 1, tilt: .8, p: (m, b) => .85 * smooth(.42, .66, m.n2 * .7 + m.clump * .3) },
    { v: ['weed_0', 'weed_1', 'weed_2'], g: .92, R: 30, s: [1.1, 2.5], near: 8, tint: [1.0, 1.2, 1.0, 1], flex: .7, glow: 1, tilt: .7, p: (m, b) => .12 + .60 * m.clump * smooth(.30, .55, m.n1) },
    { v: ['cala_0', 'cala_1', 'cala_2'], g: 2.6, R: 50, s: [.8, 1.7], near: 11, tint: [1.0, 1.25, 1.0, 1], flex: .3, glow: .8, tilt: .4, hide: .45, p: (m, b) => b.plants * .55 * smooth(.45, .66, 1 - m.n1) },
    { v: ['anth_0', 'anth_1', 'anth_2'], g: 2.9, R: 58, s: [.9, 1.9], near: 12, tint: [1.15, 1.5, 1.0, 1], flex: .25, glow: .8, tilt: .4, hide: .6, p: (m, b) => b.plants * .60 * smooth(.34, .58, m.n2) },
    { v: ['taro', 'monstera'], g: 3.1, R: 62, s: [.8, 1.7], near: 62, tint: [.56, .58, .50, 1], flex: .35, glow: .62, tilt: .3, hide: .6, p: (m, b) => b.plants * (.16 + .7 * m.wet) },
    { v: ['banana'], g: 6.8, R: 90, s: [1.9, 3.9], near: 90, tint: [.66, .66, .58, 1], flex: .40, glow: .85, cast: 1, hide: .5, p: (m, b) => b.plants * .42 * (.5 + .5 * m.wet) * (1 - smooth(.5, .8, m.slope)) },
    { v: ['pach_0', 'pach_1'], g: 4.4, R: 92, s: [1.3, 3.4], near: 16, tint: [1.05, 1.15, .9, 1], flex: .20, glow: 1, cast: 1, hide: .3, p: (m, b) => b.plants * .55 * smooth(.38, .62, m.n1 * .5 + m.n2 * .5) * (1 - smooth(.6, .9, m.slope)) },
    { v: ['pach_0', 'pach_1'], g: 1.75, R: 40, s: [.28, .75], near: 5, tint: [1.15, 1.35, 1.0, 1], flex: .5, glow: 1, tilt: .5, p: (m, b) => b.plants * .50 * smooth(.40, .60, 1 - m.n2 * .6 - m.n1 * .3 + .1) },
    { m: 'rock', v: four('rock'), g: 2.4, R: 48, s: [.18, .75], near: 12, tilt: .7, sink: .08, cast: 1, p: (m, b) => .05 + .32 * m.wet + .3 * smooth(.35, .8, m.slope) },
    { v: ['stick_0', 'stick_1', 'stick_2'], g: 1.9, R: 32, s: [.7, 1.6], near: 9, tint: [.95, .92, .85, 1], flex: 0, glow: 0, tilt: 1, sink: -.05, p: (m, b) => .42 },
  ],
};
const WHITE = .06; // in the snow a stone's third axis is up to this much longer: how deep the snow lies around it
const KMAX = 13, SINK = .17, LAID = .115; // how deep a boulder stands and a fallen trunk lies in the ground, as a part of their size

// ---------- shared pieces of shader code ----------
// how green a colour is: snow and dry wood let no light through
const LEAFY = 'float leafy(vec3 c){return smoothstep(.12,.45,1.-min(c.r,min(c.g,c.b))/max(max(c.r,c.g),.001));}';
const TONE = 'vec3 tone(vec2 p){float h=fract(sin(dot(floor(p*8.),vec2(12.9898,78.233)))*43758.5453),k=fract(h*7.31);return mix(vec3(.74,.84,.80),vec3(1.20,1.10,.92),h)*(.88+.24*k);}';
// a spray of leaves: darker deep in the crown and between the needles, snow where it is dense and seen from above
const SPRAY = /* glsl */`uniform vec4 uLeaf;uniform float uSnowy,uFull;
vec4 spray(sampler2D m,vec2 uv,float ao,vec3 p,float up){float l=max(0.,qlod(m,uv)),nr=uSnowy>0.?1.-smoothstep(1.2,3.,l):0.;vec4 c=texture2D(m,uv,-.7*nr);float g=c.a,b=dot(c.rgb,vec3(.33));c.a*=1.+l*uFull;c.rgb*=mix(uLeaf.w,1.12,ao)*uLeaf.rgb*mix(1.,mix(.30,1.25,smoothstep(.30,.95,g))*mix(.6,1.5,smoothstep(.02,.14,b)),nr);
 if(uSnowy>0.){float den=textureLod(m,uv,l+3.6).a,n=texture2D(tNoise,p.xz/5.3+p.y/3.7).r*.6+texture2D(tNoise,p.zx/1.3+p.y*.41).g*.4,f=texture2D(tNoise,p.xz/.9+p.yy*.7).g;float w=smoothstep(.06,.42,up),s=den*.42+up*.34+(n-.5)*1.05+uSnowy*(.35+.4*ao)-(1.-w)*.5+(f-.5)*.34*nr+(g-.7)*.30*nr;s=smoothstep(mix(.44,.50,nr),mix(.66,.62,nr),s);c.rgb=mix(c.rgb,vec3(.80,.84,.90)*mix(.62,1.,ao)*mix(1.,.80+.36*f,nr),s*.94);}
 return c;}`;
const FACEUP = 'vec3 fN=normalize(cross(dFdx(vWP),dFdy(vWP)));fN*=sign(dot(fN,cameraPosition-vWP));';
// a young tree whose stem stands right between the eye and the cat makes room
const YOUNG = '{vec2 a=uCenter.xz,d=cameraPosition.xz-a;if(sz<3.4)transformed*=smoothstep(.08,.34,distance(ip.xz,a+d*clamp(dot(ip.xz-a,d)/max(dot(d,d),.01),0.,1.)));}';
const vWNe = 'vWN=normalize(mat3(instanceMatrix)*objectNormal);';
// the side that is turned away from the sun gets none of it, whatever the grain of the surface says
const AWAY = '{float f=smoothstep(-.02,.18,dot(normalize(vWN),uSun));reflectedLight.directDiffuse*=f;reflectedLight.directSpecular*=f;}';
// a card never throws a shadow on itself: move it a little towards the sun
const nudge = k => `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
vDirectionalShadowCoord[0].z-=${k};
#endif
`;

export class Flora {
  constructor(q, renderer, ground) {
    this.q = q; this.tA = ground.tA; this.tB = ground.tB; this.renderer = renderer; this.group = new T.Group(); this.items = []; this.trees = []; this.rocks = []; this.grid = new Map(); this.im = {}; this.packs = {}; this.old = {}; this.uNear = { value: q.treeDist }; this.kits = {};
    this.uKind = { value: Array.from({ length: KMAX }, () => new T.Vector4(1e9, 0, 0, 0)) }; this.uPose = { value: new T.Vector2(.3, .2) }; this.uTint = { value: Array.from({ length: KMAX }, () => new T.Vector4(1, 1, 1, 1)) }; this.uRK = { value: new Float32Array(KMAX).fill(1e9) }; this.uBig = { value: Array.from({ length: KMAX }, () => new T.Vector2()) };
  }
  // ---------- loading ----------
  async pack(n, track, bump) {
    return this.packs[n] ||= (async () => {
      const pic = (f, srgb) => track(TL.loadAsync(`assets/${f}.webp`)).then(t => { t.flipY = false; if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; });
      const [r, map, nor] = await Promise.all([track(fetch(`assets/${n}.json`).then(r => { if (!r.ok) throw new Error(`${n} ${r.status}`); return r.json(); })), pic(n, 1), bump ? pic(n + '_n') : null]), g = {}; for (const k in r) if (k !== '_') g[k] = r[k].map(shape); return { g, map, nor, info: r._ || {} };
    })();
  }
  async bark(n, track) { return this.packs[n] ||= track(TL.loadAsync(`assets/${n}.webp`)).then(t => { t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; return t; }); }
  // everything one world needs. old: models that were made for the game earlier, { name: { leaves, trunk, map, bark, wide } }
  async load(world, track, old) {
    const names = STAND[world], [rk, pl, ...ts] = await Promise.all([this.pack('rocks', track, 1), this.pack('pl_' + world, track), ...names.map(async n => {
      const k = KITS[n]; if (this.kits[n]) return; if (k.old) { const o = (await old(k.old)).trees[k.old]; for (const g of [o.leaves, o.trunk]) if (!g.attributes.aX) dress(g, (x, y, z) => .25 + .75 * smooth(0, .22, Math.hypot(x, z)) * smooth(.3, .9, y)); this.kits[n] = { ...k, lod: [o, o], map: o.map, barkMap: o.bark, wide: o.wide }; return; }
      const [p, b] = await Promise.all([this.pack(k.pack, track), k.bark ? this.bark(k.bark, track) : null]); if (k.plant) { const g = p.g[k.plant]; g[0].computeBoundingBox(); const h = g[0].boundingBox.max.y, one = g.map(g => g.clone().scale(1 / h, 1 / h, 1 / h)); this.kits[n] = { ...k, lod: one.map(leaves => ({ leaves })), map: p.map, wide: g[0].boundingBox.max.x / h * 1.05 }; return; }
      this.kits[n] = { ...k, lod: [0, 1].map(i => ({ leaves: p.g[k.id + '.leaves'][i], trunk: p.g[k.id + '.trunk'][i] })), map: p.map, barkMap: b, tri: 1, wide: p.info[k.id].wide };
    })]); for (const n of names) for (const l of this.kits[n].lod) sprays(l.leaves);
    if (world === 'jungle' && !pl.g.banana) { const o = (await old('jungle')).plants; for (const n of ['banana', 'monstera', 'taro']) { const g = dress(o[n], (x, y, z) => .15 + .85 * smooth(0, .6, y + Math.hypot(x, z) * .3), [.5, 0, .5, .5]); pl.g[n] = [g, g]; } }
    if (world === 'cold' && !pl.g.young_0) for (const i of [0, 1, 2]) pl.g['young_' + i] = [sapling(i + 1, 1), sapling(i + 1, 0)];
    this.next = { world, rk, pl };
    // pictures that only another world shows leave the graphics memory; they return by themselves when they are needed again
    const on = new Set([rk.map, rk.nor, pl.map]); for (const n of names) on.add(this.kits[n].map).add(this.kits[n].barkMap); this.rest = () => { for (const k of Object.values(this.kits)) for (const t of [k.map, k.barkMap]) if (t && !on.has(t)) t.dispose(); for (const t of this.plantPics ||= []) if (!on.has(t)) t.dispose(); }; (this.plantPics ||= []).includes(pl.map) || this.plantPics.push(pl.map);
  }
  // ---------- materials ----------
  leafM(k, near) {
    return patch(new T.MeshStandardMaterial({ map: k.map, side: T.DoubleSide, alphaTest: .42, alphaToCoverage: true, roughness: .8 }), {
      key: 'crown', noMap: true, uniforms: { uLeaf: { value: new T.Vector4(...k.leaf) }, uSnowy: this.uSnowy ||= { value: 0 }, uBand: near ? this.uB0 ||= { value: new T.Vector4(-2, -1, 20, 26) } : this.uB1 ||= { value: new T.Vector4(20, 26, 60, 68) }, uGlowL: { value: k.glow }, uFull: { value: k.full || .32 }, uSpray: { value: new T.Vector2(...k.lod[near ? 0 : 1].leaves.spray) } },
      vPars: `attribute vec4 aX;varying vec3 vWN,vLoc,vTone;varying float vAO,vFade;uniform vec4 uBand;uniform vec2 uSpray;${TONE}`,
      vBegin: `vAO=aX.x;vec4 ip=instanceMatrix[3];float sz=length(instanceMatrix[1].xyz);vLoc=position*sz;vTone=tone(ip.xz);{float dd=distance(ip.xz,uCenter.xz);vFade=smoothstep(uBand.x,uBand.y,dd)*(1.-smoothstep(uBand.z,uBand.w,dd));}
 {float sw=position.y*position.y,ph=ip.x*.3+ip.z*.2;transformed.xz+=(uWind*(.012+.010*uStorm)*(.6+sin(uTime*.9+ph))+vec2(sin(uTime*2.3+vLoc.x*1.1+ph),cos(uTime*2.+vLoc.z*1.1+ph))*(.05+.05*uStorm)/max(sz,3.))*sw;transformed.y+=sin(uTime*2.7+vLoc.x*1.3+vLoc.z*.9)*(.03+.05*uStorm)/max(sz,3.)*sw;}
 // a branch between the eye and the cat, or right before the eye, draws back to the trunk as a whole; loose sprays shrink where they are
 {vec3 an=vec3(aX.z*2.-1.,aX.y*1.1,aX.w*2.-1.),A=uCenter+vec3(0.,.35,0.),D=cameraPosition-A,w=(instanceMatrix*vec4(an,1.)).xyz;float L=dot(D,D);
 if(L<400.){float t=clamp(dot(w-A,D)/max(L,.01),0.,1.),k=smoothstep(.75,1.2,distance(w,A+D*t)/(mix(uSpray.y,length(an.xz),uSpray.x)*sz*(1.+1.2*t*t)+mix(.12,.8,t*t)));an.xz*=1.-uSpray.x;transformed=an+(transformed-an)*k;${YOUNG}}if(vFade<=0.)transformed*=0.;}`,
      vEnd: vWNe + nudge('length(instanceMatrix[1].xyz)*.030/259.'), fPars: 'varying vec3 vWN,vLoc,vTone;varying float vAO,vFade;uniform float uGlowL;' + LEAFY + SPRAY,
      fColor: `${FACEUP}vec4 sp=spray(map,vMapUv,vAO,vLoc,fN.y);diffuseColor=vec4(sp.rgb*vTone,sp.a*mix(.30,1.,vFade));`, fNormal: 'normal=normalize((viewMatrix*vec4(normalize(vWN),0.)).xyz);', fRough: 'roughnessFactor=mix(.95,.62,vAO);',
      fLit: `reflectedLight.directSpecular*=.22;reflectedLight.indirectDiffuse*=mix(.40,1.,vAO);reflectedLight.indirectSpecular*=vAO*.5;{float bk=max(dot(normalize(vWP-cameraPosition),uSun),0.);reflectedLight.directDiffuse+=gSunL*diffuseColor.rgb*vec3(1.05,1.15,.50)*RECIPROCAL_PI*uGlowL*leafy(diffuseColor.rgb)*mix(.35,1.,vAO)*(.22+.78*bk*bk*bk);}`,
    });
  }
  // the shadow of the crowns in the rain forest. Gaps that lie behind each other as seen from the sun let flecks of light through to the ground
  shadeM() {
    const m = new T.MeshDepthMaterial(); m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tNoise: U.tNoise, uSun: U.uSun, uCenter: U.uCenter, uTime: U.uTime });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun,uCenter;uniform float uTime;varying vec2 vFl;').replace('#include <project_vertex>', '#include <project_vertex>\n{vec4 w=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nw=instanceMatrix*w;\n#endif\nvFl=w.xz-uSun.xz*((w.y-uCenter.y)/max(uSun.y,.15))+vec2(sin(uTime*.61),cos(uTime*.47))*.05;}');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tNoise;varying vec2 vFl;').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif(texture2D(tNoise,vFl/21.).r*.45+texture2D(tNoise,vFl.yx/6.3).g*.55>FLECK)discard;'.replace('FLECK', '.535'));
    }; m.customProgramCacheKey = () => 'flecks'; return m;
  }
  trunkM(k) {
    const tri = !!k.tri; return patch(new T.MeshStandardMaterial({ map: k.barkMap, roughness: .92 }), {
      key: tri ? 'bark3' : 'bark1', noMap: true, uniforms: { uWood: { value: new T.Vector4(...(k.wood || [1, 1, 1]), k.px || 1) }, uSnowy: this.uSnowy },
      vPars: 'attribute vec4 aX;varying vec3 vWN,vOP,vON;varying float vAO;', vBegin: `vAO=aX.x;vec4 ip=instanceMatrix[3];float sz=length(instanceMatrix[1].xyz);vOP=position*sz;vON=objectNormal;{float sw=position.y*position.y;transformed.xz+=uWind*(.012+.010*uStorm)*(.6+sin(uTime*.9+ip.x*.3+ip.z*.2))*sw;}
 if(distance(uCenter,cameraPosition)<20.)${YOUNG}`, vEnd: vWNe,
      fPars: `uniform vec4 uWood;uniform float uSnowy;varying vec3 vWN,vOP,vON;varying float vAO;float gH;
vec3 bumped(vec3 N,float h,float s){vec3 x=dFdx(vViewPosition),y=dFdy(vViewPosition),a=cross(y,N),b=cross(N,x);float d=dot(x,a);vec3 g=sign(d)*(dFdx(h)*a+dFdy(h)*b);return normalize(abs(d)*N+g*s);}`,
      fColor: `${tri ? 'vec3 bw=pow(abs(normalize(vON)),vec3(4.));bw/=bw.x+bw.y+bw.z;vec3 q_=vOP/uWood.w;vec3 bk=vec3(0.);if(bw.x>.05)bk+=texture2D(map,q_.zy).rgb*bw.x;if(bw.z>.05)bk+=texture2D(map,q_.xy).rgb*bw.z;if(bw.y>.05)bk+=texture2D(map,q_.xz).rgb*bw.y;' : 'vec3 bk=texture2D(map,vMapUv).rgb*1.2;'}
 gH=dot(bk,vec3(.33));vec3 wn=normalize(vWN);float n1=texture2D(tNoise,vec2(vWP.x+vWP.z,vWP.y*.45)/3.1).r,n2=texture2D(tNoise,vec2(vWP.x-vWP.z,vWP.y)/.9).g;bk*=uWood.rgb*mix(.45,1.05,vAO)*(.75+.5*n1);
 if(uJun>0.){float m=smoothstep(.52,.72,n1*.55+n2*.30+max(wn.y,0.)*.35+(1.-smoothstep(0.,3.5,vOP.y))*.28);bk=mix(bk*.80,vec3(.052,.080,.020)*(.55+n2),m*.85);float li=smoothstep(.66,.74,n2*.6+(1.-n1)*.4);bk=mix(bk,vec3(.27,.29,.24)*(.6+.6*n1),li*.5);}
 else if(uSnowy>0.){float w=dot(wn.xz,normalize(uWind+1e-3));float s=smoothstep(.60,.80,n2*.45+n1*.25+w*.18+max(wn.y,0.)*.9);bk=mix(bk,vec3(.82,.86,.91),s*.92);}
 bk*=mix(.55,1.,smoothstep(-.1,.7,vOP.y));diffuseColor.rgb=bk;`, fNormal: 'normal=bumped(normal,gH,.05);', fLit: AWAY + 'reflectedLight.indirectDiffuse*=mix(.35,1.,vAO);reflectedLight.indirectSpecular*=vAO*.5;',
    });
  }
  rockM(rk) {
    return patch(new T.MeshStandardMaterial({ map: rk.map, normalMap: rk.nor, normalScale: new T.Vector2(1.25, 1.25), roughness: .88 }), {
      key: 'stone', uniforms: { tA: this.tA, tB: this.tB, uRK: this.uRK, uSnowy: this.uSnowy },
      vPars: `attribute vec4 aX;uniform float uRK[${KMAX}];varying vec3 vWN;varying float vAO,vHt,vSn;`,
      vBegin: `vAO=aX.x;vSn=clamp((length(instanceMatrix[2].xyz)/length(instanceMatrix[0].xyz)-1.)*WHITE,0.,1.);{vec4 ip=instanceMatrix[3];float R=uRK[int(aX.w*255.+.5)],dd=distance(ip.xz,uCenter.xz),rr=R*(.55+.45*fract(ip.x*7.13+ip.z*3.77));transformed*=1.-smoothstep(rr*.82,rr,dd);vHt=(position.y-aX.z*.25)*length(instanceMatrix[1].xyz);}`.replace('WHITE', (1 / WHITE).toFixed(1)), vEnd: vWNe,
      fPars: 'precision highp sampler2DArray;uniform sampler2DArray tA,tB;uniform float uSnowy;varying vec3 vWN;varying float vAO,vHt,vSn;float gSt,gDt;vec3 gDn,gCn;',
      fColor: `vec3 wn=normalize(vWN),aw=pow(abs(wn),vec3(5.));aw/=aw.x+aw.y+aw.z;float L=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722)),lk=pow(clamp(L,.02,.6)/.20,-.42);L*=lk;diffuseColor.rgb*=lk;float fd=1.-smoothstep(18.,75.,distance(vWP,cameraPosition));vec4 d1=vec4(0.),d2=vec4(0.),e;gDn=vec3(0.);
 {vec3 q=vWP/2.6;if(aw.x>.04){d1+=texture(tA,vec3(q.zy,3.))*aw.x;e=texture(tB,vec3(q.zy,3.));gDn+=aw.x*vec3(0.,e.y*2.-1.,e.x*2.-1.);}if(aw.y>.04){d1+=texture(tA,vec3(q.xz,3.))*aw.y;e=texture(tB,vec3(q.xz,3.));gDn+=aw.y*vec3(e.x*2.-1.,0.,e.y*2.-1.);}if(aw.z>.04){d1+=texture(tA,vec3(q.xy,3.))*aw.z;e=texture(tB,vec3(q.xy,3.));gDn+=aw.z*vec3(e.x*2.-1.,e.y*2.-1.,0.);}}
 gDt=fd*smoothstep(.10,.6,vHt+.1);float dl=dot(d1.rgb,vec3(.2126,.7152,.0722))/.155;float n1=texture2D(tNoise,vWP.xz/7.+vWP.y/9.).r,n2=texture2D(tNoise,vWP.zx/1.3+vWP.y/1.7).g;vec3 c=diffuseColor.rgb*mix(1.,clamp(dl,.45,1.8),.55*gDt);
 vec3 top;float ty;gCn=vec3(0.);
 // what lies on it is the real thing from the ground: moss in the jungle, powder snow in the mountains
 vec4 cv=vec4(0.,0.,0.,.5);if(uSand<=0.||uJun>0.){float cl=uJun,cs=uJun>0.?1.25:1.7;vec3 q=vWP/cs;cv=vec4(0.);vec4 g;if(aw.x>.04){cv+=texture(tA,vec3(q.zy,cl))*aw.x;g=texture(tB,vec3(q.zy,cl));gCn+=aw.x*vec3(0.,g.y*2.-1.,g.x*2.-1.);}if(aw.y>.04){cv+=texture(tA,vec3(q.xz,cl))*aw.y;g=texture(tB,vec3(q.xz,cl));gCn+=aw.y*vec3(g.x*2.-1.,0.,g.y*2.-1.);}if(aw.z>.04){cv+=texture(tA,vec3(q.xy,cl))*aw.z;g=texture(tB,vec3(q.xy,cl));gCn+=aw.z*vec3(g.x*2.-1.,g.y*2.-1.,0.);}gCn*=fd;}
 if(uJun>0.){c=mix(vec3(L),c,.22)*vec3(.54,.60,.50)*(.7+.5*n1);top=mix(vec3(dot(cv.rgb,vec3(.2126,.7152,.0722))),cv.rgb,.55)*vec3(.62,.98,.42)*(.70+.75*n2);ty=smoothstep(.43,.53,wn.y*.42+n1*.55+n2*.18+(d1.a-.5)*.20+(cv.a-.5)*.30);}
 else if(uSand>0.){c=mix(vec3(L),c,.30)*mix(vec3(1.),uSandC*1.9,.72)*1.25*(.80+.40*n1);top=uSandC*.80*(.9+.2*n2);ty=smoothstep(.78,.98,wn.y+(n1-.5)*.35+(d1.a-.5)*.25)*.7;}
 else{c=mix(vec3(L),c,.34)*vec3(1.30,1.29,1.31)*(.78+.44*n1);top=vec3(.855,.878,.905)*(.90+.16*n2);ty=smoothstep(.40,.56,wn.y*.62+(n1-.5)*.42+(n2-.5)*.24+(d1.a-.5)*.24+uSnowy*.35-(1.-vSn)*.40);ty*=smoothstep(.05,.22,vHt+.12);}
 // the ground creeps up around it
 float ft=1.-smoothstep(-.02,.03+.26*n1*n1+.10*n2,vHt);gSt=max(ty,ft*(uJun>0.?.75:uSand>0.?.8:.9*vSn)*smoothstep(-.2,.5,wn.y+.35));c=mix(c,top,gSt);diffuseColor.rgb=c;`,
      fNormal: 'vec3 wm=normalize((vec4(normal,0.)*viewMatrix).xyz+gDn*1.1*gDt);wm=normalize(mix(wm,normalize(vWN)+vec3(0.,.35,0.)+gCn*(uJun>0.?1.15:.40),gSt*.85));normal=normalize((viewMatrix*vec4(wm,0.)).xyz);', fRough: 'roughnessFactor=mix(mix(.86,.55,uStorm*uJun),.92,gSt);', fLit: AWAY + `reflectedLight.indirectDiffuse*=mix(.42,1.,vAO);reflectedLight.indirectSpecular*=vAO*mix(.7,min(.7,.18+.5*uStorm+.4*uNight),uJun);
 // the bright ground around it lights its shaded sides
 if(uJun<.5){vec3 wb=normalize((vec4(normal,0.)*viewMatrix).xyz);reflectedLight.indirectDiffuse+=diffuseColor.rgb*uSunCol*gLM.r*mix(vec3(.24+.56*vSn),uSandC,min(uSand,1.))*(.30-.18*wb.y)*mix(.5,1.,vAO);}`,
    });
  }
  plantM(map) {
    return patch(new T.MeshStandardMaterial({ map, side: T.DoubleSide, alphaTest: .40, alphaToCoverage: true, roughness: .72 }), {
      key: 'cover', uniforms: { uKind: this.uKind, uTint: this.uTint, uBig: this.uBig, uSnowy: this.uSnowy, uPose: this.uPose },
      vPars: `attribute vec4 aX;uniform vec4 uKind[${KMAX}],uTint[${KMAX}];uniform vec2 uBig[${KMAX}];uniform vec2 uPose;varying vec3 vWN;varying vec4 vTi;varying float vAO,vGl,vFr,vBig;`,
      vBegin: `vAO=aX.x;int K=int(aX.w*255.+.5);vec4 kd=uKind[K];vTi=uTint[K];vGl=kd.z;float tall=step(1.5,kd.w);vFr=kd.w-2.*tall;vec4 ip=instanceMatrix[3];float sz=length(instanceMatrix[1].xyz);vec2 aw=ip.xz-uCenter.xz;float dd=length(aw),rr=kd.x*(.55+.45*fract(ip.x*7.13+ip.z*3.77));
 transformed*=1.-smoothstep(rr*.80,rr,dd);vBig=smoothstep(.45,.6,uBig[K].x);
 // between the eye and the cat: a plant whose stem stands in the way makes room, leaves that only reach in are pressed aside
 if(tall>.5){vec2 bg=uBig[K]*sz,D=cameraPosition.xz-uCenter.xz;float Ld=max(length(D),.01);vec2 u=D/Ld,nn=vec2(-u.y,u.x);float s=-dot(aw,-u),l=dot(aw,nn),sd=l<0.?-1.:1.;l*=sd;
  float on=step(Ld,22.)*smoothstep(-bg.x-.5,-bg.x*.3,s)*(1.-smoothstep(Ld+.6,Ld+1.6,s-bg.x))*step(l,bg.x+1.);if(on>0.){transformed*=mix(1.,smoothstep(.14,.58,l),on*smoothstep(.0,.45,s)*smoothstep(.34,.70,bg.y));
  vec3 wv=mat3(instanceMatrix)*transformed;float ws=s+dot(wv.xz,u),wl=l+dot(wv.xz,nn)*sd,c=mix(.40,.66,clamp(ws/Ld,0.,1.));vec2 ps=nn*sd*max(c-wl,0.)*.88*on*smoothstep(-1.1,-.2,ws)*smoothstep(.10,.45,wv.y);transformed+=vec3(ps.x,0.,ps.y)*mat3(instanceMatrix)/(sz*sz);}}
 // the small ones stay below the line of sight
 else{vec2 bg=uBig[K]*sz,D=cameraPosition.xz-uCenter.xz;float Ld=max(length(D),.01),t=dot(aw,D)/(Ld*Ld),l=abs(dot(aw,vec2(-D.y,D.x)))/Ld;transformed*=mix(1.,clamp((mix(uPose.y,cameraPosition.y-ip.y,min(t,1.))-.04)/max(bg.y,.01),0.,1.),smoothstep(.02,.12,t)*step(t,1.15)*(1.-smoothstep(0.,.3,l-bg.x*.5-uPose.x*(1.-min(t,1.)))));}
 {vec2 bn=uWind*(.16+.13*sin(uTime*1.7+ip.x*.6+ip.z*.4))*(1.+uStorm)+vec2(sin(uTime*3.1+ip.x*9.+position.x*6.),cos(uTime*2.7+ip.z*9.+position.z*6.))*.05*(1.+uStorm)+aw/(dd+.02)*(1.-smoothstep(.15,.95,dd))*1.1*step(.01,kd.y);float b=min(position.y*position.y,.35)*2.*kd.y;vec3 o=vec3(bn.x,0.,bn.y)*b*sz;transformed+=o*mat3(instanceMatrix)/(sz*sz);transformed.y-=dot(bn,bn)*b*.35;}`,
      vEnd: vWNe, fPars: 'uniform float uSnowy;varying vec3 vWN;varying vec4 vTi;varying float vAO,vGl,vFr,vBig;',
      fColor: `diffuseColor.a*=1.+max(0.,qlod(map,vMapUv))*.34;{vec3 c=diffuseColor.rgb;float L=dot(c,vec3(.2126,.7152,.0722)),n=texture2D(tNoise,vWP.xz/9.).r,n2=texture2D(tNoise,vWP.zx/1.1+vWP.y*.7).g;c=mix(vec3(L),c,vTi.a)*vTi.rgb*mix(.34,1.10,vAO)*mix(vec3(.80,.86,.84),vec3(1.16,1.08,.92),n);
 if(uSnowy>0.&&vFr>0.){${FACEUP}float s=smoothstep(.62,.80,n2*.55+n*.20+fN.y*.22+uSnowy*.30);c=mix(c,vec3(.82,.86,.91),s*vFr);}if(vBig>0.)c*=mix(1.,(.62+.62*texture2D(tNoise,vMapUv*7.).r)*(.80+.34*texture2D(tNoise,vMapUv*31.).g),vBig);diffuseColor.rgb=c;}`,
      fNormal: 'normal=normalize(mix(normal,(viewMatrix*vec4(normalize(vWN*vec3(1.,.4,1.)+vec3(0.,1.1,0.)),0.)).xyz,mix(.45,.10,vBig)));', fRough: 'roughnessFactor=mix(roughnessFactor,.58,vBig);', fLit: `reflectedLight.directSpecular=min(reflectedLight.directSpecular*mix(.45,.30,vBig),gSunL*(diffuseColor.rgb*.9+.012));reflectedLight.indirectDiffuse*=mix(.45,1.,vAO);reflectedLight.indirectSpecular*=vAO*mix(vec3(.38),diffuseColor.rgb/max(dot(diffuseColor.rgb,vec3(.33)),.02)*.34,uJun*.6);{float bk=max(dot(normalize(vWP-cameraPosition),uSun),0.);reflectedLight.directDiffuse+=gSunL*diffuseColor.rgb*vec3(1.08,1.12,.60)*RECIPROCAL_PI*vGl*mix(.4,1.,vAO)*(.30+1.3*bk*bk);}`,
    });
  }
  impM(s) {
    return patch(new T.MeshStandardMaterial({ map: s.col, alphaTest: .38, alphaToCoverage: true, roughness: .9 }), {
      key: 'far', noMap: true, uniforms: { tN: { value: s.nor }, uNear: this.uNear, uGlowL: { value: s.glow } }, vPars: `attribute float aYaw;uniform float uNear;varying vec3 vI,vTone;varying vec2 vRot;varying float vFade,vY;${TONE}`,
      vBegin: `vec4 ip=instanceMatrix*vec4(0.,0.,0.,1.);vec2 tc=normalize(cameraPosition.xz-ip.xz);float yw=atan(tc.x,tc.y),c_=cos(yw),s_=sin(yw);transformed.xz=vec2(position.x*c_,-position.x*s_);float dd=distance(uCenter.xz,ip.xz);vFade=smoothstep(uNear-8.,uNear,dd);if(vFade<=0.)transformed*=0.;
 float f=mod((yw-aYaw)/6.2831853*8.+16.,8.),i=floor(f);vI=vec3(i,mod(i+1.,8.),f-i);vRot=vec2(cos(aYaw),sin(aYaw));vTone=tone(ip.xz);vY=position.y;`,
      fPars: 'uniform sampler2D tN;uniform float uGlowL;varying vec3 vI,vTone;varying vec2 vRot;varying float vFade,vY;vec2 cell(float i,vec2 uv){i=floor(i+.5);return (vec2(mod(i,4.),floor(i/4.+.01))+uv)/vec2(4.,2.);}vec4 gFN;' + LEAFY,
      fColor: `vec2 ua=cell(vI.x,vMapUv),ub=cell(vI.y,vMapUv);float mx=smoothstep(.30,.70,vI.z);vec4 im=mix(texture2D(map,ua),texture2D(map,ub),mx);gFN=mix(texture2D(tN,ua),texture2D(tN,ub),mx);im.rgb/=max(im.a,.03);gFN.rgb/=max(gFN.a,.03);diffuseColor=vec4(im.rgb*im.rgb*vTone,im.a*(1.+max(0.,qlod(map,vMapUv/vec2(4.,2.)))*.30)*mix(.32,1.,vFade));`,
      fNormal: 'vec3 o_=normalize(gFN.rgb*2.-1.+vec3(0.,1e-3,0.));normal=normalize((viewMatrix*vec4(o_.x*vRot.x+o_.z*vRot.y,o_.y,-o_.x*vRot.y+o_.z*vRot.x,0.)).xyz);',
      fLit: `{float sh=mix(texture2D(uTS,vWP.xz/4096.+.5).r,1.,smoothstep(.05,.65,vY));reflectedLight.directDiffuse*=sh*.86;reflectedLight.directSpecular*=sh*.15;float bk=max(dot(normalize(vWP-cameraPosition),uSun),0.);reflectedLight.directDiffuse+=gSunL*sh*diffuseColor.rgb*vec3(1.05,1.15,.50)*RECIPROCAL_PI*uGlowL*leafy(diffuseColor.rgb)*(.16+.62*bk*bk*bk);reflectedLight.indirectDiffuse*=mix(.55,1.,smoothstep(0.,.5,vY));reflectedLight.indirectSpecular*=.4;}`,
    });
  }
  // pictures of a tree from eight sides, with the direction every leaf faces, for the far forest
  shoot(k) {
    const r = this.renderer, w = k.wide * 1.03, big = k.wide > .40, tw = big ? 512 : 256, V = 8, sc = new T.Scene(), rt = () => new T.WebGLRenderTarget(tw * 4, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, anisotropy: 4 }), col = rt(), nor = rt(), ms = this.ms ||= new T.WebGLRenderTarget(2048, 1024, { samples: 4 }); ms.viewport.set(0, 0, tw * 4, 1024);
    // everything is drawn with smooth edges on one big working surface and then copied. The surface goes when the loading is over: some drivers lose the next drawing if it is deleted at once
    clearTimeout(this.msT); this.msT = setTimeout(() => { this.ms.dispose(); this.ms = null; }, 5000);
    const VS = 'attribute vec4 aX;varying vec2 u;varying vec3 p,n,vWP;varying float a,x;varying vec3 q;uniform float S;void main(){u=uv;a=aX.x;p=position*S;n=normal;vec4 w=modelMatrix*vec4(position,1.);x=(mat3(modelMatrix)*position).x;vWP=position;q=(viewMatrix*w).xyz;gl_Position=projectionMatrix*viewMatrix*w;}', FS = b => `uniform sampler2D m,tNoise;uniform float mode,W;uniform vec3 wood;varying vec2 u;varying vec3 p,n,vWP;varying float a,x;varying vec3 q;float qlod(sampler2D s,vec2 uv){vec2 z=vec2(textureSize(s,0)),a=dFdx(uv)*z,b=dFdy(uv)*z;return .5*log2(max(max(dot(a,a),dot(b,b)),1e-6));}${SPRAY}void main(){if(abs(x)>W)discard;${b ? 'vec4 c=vec4(wood*mix(.45,1.05,a),1.);' : 'vec3 fN=normalize(cross(dFdx(q),dFdy(q)));fN*=sign(fN.z);vec4 c=spray(m,u,a,p,fN.y);if(c.a<.40)discard;'}gl_FragColor=mode<.5?vec4(sqrt(max(c.rgb,0.)),1.):vec4(normalize(n)*.5+.5,1.);}`;
    const u = { m: { value: k.map }, tNoise: U.tNoise, mode: { value: 0 }, W: { value: w }, S: { value: k.old === 'palm' ? 8 : 12 }, uLeaf: { value: new T.Vector4(...k.leaf) }, uSnowy: this.uSnowy, uFull: { value: k.full || .32 }, wood: { value: new T.Vector3(...MEAN[k.bark || k.old || 'bk_fir'].map((c, i) => c * (k.wood || [1, 1, 1])[i] * (this.built === 'jungle' ? [.58, .64, .80][i] : .9))) } }, ml = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: u, vertexShader: VS, fragmentShader: FS(0) }), mw = new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS(1) }), o = k.lod[0];
    for (let v = 0; v < V; v++) for (const [g, m] of [[o.leaves, ml], [o.trunk, mw]]) if (g) { const e = new T.Mesh(g, m); e.position.set((v % 4) * 2 * w + w, (v / 4 | 0) * 1.04 + .02, 0); e.rotation.y = -v / V * 2 * Math.PI; e.frustumCulled = false; sc.add(e); }
    const cam = new T.OrthographicCamera(0, 8 * w, 2.08, 0, .1, 20); cam.position.z = 8; const cc = new T.Color(); r.getClearColor(cc); const ca = r.getClearAlpha(), sh = r.shadowMap.autoUpdate, ac = r.autoClear; r.shadowMap.autoUpdate = false; r.setClearColor(0, 0); r.autoClear = false;
    const cp = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: ms.texture }, k: { value: tw / 512 } }, vertexShader: 'uniform float k;varying vec2 v;void main(){v=vec2(uv.x*k,uv.y);gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;uniform sampler2D t;void main(){gl_FragColor=texture2D(t,v);}' }), qd = new T.Mesh(new T.PlaneGeometry(2, 2), cp), s2 = new T.Scene(); qd.frustumCulled = false; s2.add(qd);
    for (const [t, m] of [[col, 0], [nor, 1]]) { u.mode.value = m; r.setRenderTarget(ms); r.clear(); r.render(sc, cam); r.setRenderTarget(t); r.render(s2, cam); } r.setRenderTarget(null); cp.dispose(); qd.geometry.dispose(); r.setClearColor(cc, ca); r.shadowMap.autoUpdate = sh; r.autoClear = ac; ml.dispose(); mw.dispose();
    const plane = new T.PlaneGeometry(2 * w, 1.04); plane.translate(0, .50, 0); return { col: col.texture, nor: nor.texture, rt: [col, nor], plane, glow: k.glow };
  }
  // ---------- building a world ----------
  mesh(name, g, m, n, cast) { const i = new T.InstancedMesh(g, m, n); i.count = 0; i.frustumCulled = false; i.castShadow = !!cast; i.receiveShadow = true; this.group.add(i); return this.im[name] = i; }
  settle(b) {
    const { world, rk, pl } = this.next; (this.uSnowy ||= { value: 0 }).value = world === 'cold' ? .22 + .30 * (b.snowfall ?? .3) : 0; if (this.built === world && this.snowWas === this.uSnowy.value) return; this.snowWas = this.uSnowy.value; const same = this.built === world; this.built = world;
    if (same) { this.slots.forEach((s, i) => { for (const t of s.shot.rt) t.dispose(); const pl = s.shot.plane, m = this.im['imp' + i]; s.shot = this.shoot(s.kit); s.shot.plane.dispose(); s.shot.plane = pl; m.material.dispose(); m.material = this.impM(s.shot); }); return; }
    for (const i of Object.values(this.im)) { this.group.remove(i); i.dispose(); i.material.dispose(); } for (const s of this.slots || []) { for (const t of s.shot.rt) t.dispose(); s.shot.plane.dispose(); } this.im = {};
    this.slots = STAND[world].map((n, i) => {
      const kit = this.kits[n], L0 = this.leafM(kit, 1), L1 = this.leafM(kit, 0), W = kit.lod[0].trunk ? this.trunkM(kit) : null, shot = this.shoot(kit), imp = this.impM(shot); this.mesh('leaf' + i, kit.lod[0].leaves, L0, 170, 1); this.mesh('leafB' + i, kit.lod[1].leaves, L1, 900, 1); if (world === 'jungle') this.im['leaf' + i].customDepthMaterial = this.im['leafB' + i].customDepthMaterial = this.shadeM(); if (W) { this.mesh('trunk' + i, kit.lod[0].trunk, W, 170, 1); this.mesh('trunkB' + i, kit.lod[1].trunk, W, 900, 1); }
      const m = this.mesh('imp' + i, shot.plane, imp, 9000, 0); m.receiveShadow = false; m.geometry.setAttribute('aYaw', new T.InstancedBufferAttribute(new Float32Array(9000), 1)); return { kit, shot, imp };
    });
    if (!rk.laid) { rk.laid = 1; lay(rk.g.log[0]); } const mR = this.mR = this.rockM(rk), used = new Set(), tag = (g, k, deep = 0) => { if (used.has(g)) { const c = new T.BufferGeometry(); for (const n in g.attributes) c.setAttribute(n, g.attributes[n]); c.setIndex(g.index); c.setAttribute('aX', g.attributes.aX.clone()); g = c; } used.add(g); const a = g.attributes.aX.array; if (a[3] !== k || deep) { for (let i = 3; i < a.length; i += 4) { a[i] = k; if (deep) a[i - 1] = deep * 1020; } g.attributes.aX.needsUpdate = true; } return g; }; this.uRK.value.fill(1e9); this.uRK.value[0] = 1e9;
    this.rockKind = ROCKS[world]; this.rockKind.forEach((n, i) => { this.mesh('rock' + i, tag(rk.g[n][0], 0, SINK), mR, 240, 1); this.mesh('rockB' + i, tag(rk.g[n][1], 0, SINK), mR, 1100, 1); }); rk.g.log[0].computeBoundingBox(); this.mesh('log', tag(rk.g.log[0], 0, LAID), mR, 60, 1);
    rk.g[this.rockKind[0]][0].computeBoundingBox(); this.rockTop = this.rockKind.map(n => { rk.g[n][0].computeBoundingBox(); return rk.g[n][0].boundingBox.max.y; });
    // small plants and stones. A plant may have a stem that sits on another part of the picture
    const mP = this.plantM(pl.map); if (world === 'jungle' && !pl.g.pach_0.joined) { for (const j of [0, 1]) pl.g['pach_' + j] = pl.g['pach_' + j].map((g, l) => { const a = pl.g['pacb_' + j][l], o = new T.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'aX']) { const x = g.attributes[k], y = a.attributes[k], z = new x.array.constructor(x.array.length + y.array.length); z.set(x.array); z.set(y.array, x.array.length); o.setAttribute(k, new T.BufferAttribute(z, x.itemSize, x.normalized)); } const n = g.attributes.position.count, I = new Uint16Array(g.index.count + a.index.count); I.set(g.index.array); a.index.array.forEach((v, i) => { I[g.index.count + i] = v + n; }); o.setIndex(new T.BufferAttribute(I, 1)); return o; }); pl.g.pach_0.joined = 1; }
    this.kinds = COVER[world].map((c, i) => {
      const rock = c.m === 'rock', src = rock ? rk.g : pl.g, id = i + 1, mat = rock ? mR : c.kit ? this.plantM(this.kits[c.kit].map) : mP; if (rock) this.uRK.value[id] = c.R; else { this.uKind.value[id].set(c.R, c.flex || 0, c.glow || 0, (c.frost || 0) + (c.hide || c.cast ? 2 : 0)); this.uTint.value[id].set(...c.tint); }
      const meshes = c.v.map((n, j) => { const [g, h] = src[n], area = Math.PI / (c.g * c.g) / c.v.length * 1.6; return [this.mesh(`c${i}_${j}`, tag(g, id, rock ? c.sink : 0), mat, Math.min(4000, Math.ceil(area * (c.near + 4) ** 2) + 8), c.cast || rock && c.g > 1), g === h ? null : this.mesh(`c${i}_${j}b`, tag(h, id, rock ? c.sink : 0), mat, Math.min(6000, Math.ceil(area * (c.R * 1.25) ** 2 * .7) + 8), c.cast)]; });
      if (!rock) { const u = this.uBig.value[id].set(0, 0); for (const n of c.v) { const g = src[n][0]; g.boundingBox || g.computeBoundingBox(); const b = g.boundingBox; u.x = Math.max(u.x, -b.min.x, b.max.x, -b.min.z, b.max.z); u.y = Math.max(u.y, b.max.y * (c.flat || 1)); } }
      const w = c.w || c.v.map(() => 1 / c.v.length), cum = []; w.reduce((s, x, k) => cum[k] = s + x, 0); return { ...c, id, rock, meshes, cum, cells: new Map() };
    });
  }
  key(x, z) { return (Math.floor(x / 16) + 512) * 1024 + Math.floor(z / 16) + 512; }
  populate(ter, b) {
    this.ter = ter; this.b = b; this.settle(b); const wet = !!b.jungle, dry = !!b.desert, r = rng(b.seed * 97 + 1), its = this.items = []; this.grid.clear(); this.last = null; for (const k of this.kinds) k.cells.clear();
    const nz = (x, z) => Math.sin(x * .011 + b.seed) * Math.cos(z * .013 - b.seed) + Math.sin(x * .031 + z * .017) * .6 + Math.sin(z * .043 - x * .021 + 2) * .4;
    const free = (x, z, d, big) => { const n = big ? 2 : 1; for (let i = -n; i <= n; i++)for (let j = -n; j <= n; j++)for (const o of this.grid.get(this.key(x + i * 16, z + j * 16)) || []) if ((!big || o.big) && (o.x - x) ** 2 + (o.z - z) ** 2 < (d + o.r * .6) ** 2) return false; return true; };
    const put = o => { o.y = ter.height(o.x, o.z); its.push(o); const k = this.key(o.x, o.z); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(o); };
    const cnt = [0, 0, 0], lake = b.lake ?? -1e9, tries = wet ? 72000 : dry ? 34000 : 30000;
    for (let i = 0; i < tries; i++) {
      const R = 1500 * (wet ? r() ** .66 : Math.sqrt(r())), a = r() * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R, u = r(), v = r(), c = r(), h = ter.base(x, z), sl = ter.slope(x, z);
      if (h < lake + .7 || sl > .85 || R < 9 || R > 120 && [[14, 0], [-14, 0], [0, 14], [0, -14]].some(([i, j]) => ter.slope(x + i, z + j) > .8)) continue; const tl = b.treeline * (.8 + .4 * v), n = nz(x, z); if (h - Math.max(lake, b.min) > tl + 60 * n * .3) continue;
      if (u > b.trees * smooth(-1.3, .9, n + (b.trees - .5)) * (R < 60 ? wet ? .75 : .45 : 1)) continue; let k, s, rad, gap = 2.2, soft = false, big = false, w = .85 + r() * .4;
      if (wet) { // tall crowns stand apart, everything else fills the space below them
        if (c < .24) { k = 0; s = 21 + v * 15; gap = 9.5; big = true; } else if (c < .44) { k = 1; s = 15 + v * 12; gap = 7.5; big = true; } else if (c < .44 + b.palms * .9) { k = 2; s = v < .4 ? 2.4 + r() * 2 : 5 + r() * 6.5; gap = 2.6; soft = s < 4.4; } else if (c < .84) { k = 1; s = 3.4 + v * 5.5; gap = 3.4; soft = s < 5; } else continue; rad = k === 2 ? .10 + s * .016 : k === 0 ? s * .040 * w : .08 + s * .024;
      } else if (dry) {
        const pa = b.desert === 2 ? .25 : b.grass > .8 ? .42 : .24; if (c < pa) { k = 0; s = v < .30 ? 1.4 + r() * 1.3 : 3.8 + r() * 4.2; rad = .08 + s * .022; soft = s < 3; gap = 4; } else if (c < pa + .16 && b.desert !== 2) { k = 1; s = 2.6 + v * 4.4; rad = .07 + s * .024; soft = s < 3.4; gap = 4; } else { k = 2; s = .42 + v * v * 1.15; w = 2.0 + r() * 1.2; rad = .2; soft = true; gap = 1.4; }
      } else { k = v > .46 && c < .70 ? 0 : 1; s = k ? v < .46 ? 1.7 + r() * 4.6 : 5.5 + r() * 7 : 11 + r() * 12; w = 1.02 + r() * .42; rad = .07 + s * .015; soft = s < 4.6; gap = 1.3 + s * .085; }
      if (cnt[k] > 8990 || !free(x, z, gap, big) || big && !free(x, z, 2.4)) continue; cnt[k]++; const K = this.slots[k].kit, C = K.crown || [.66, .34]; put({ t: 0, k, x, z, s, a: r() * 6.28, r: rad, w, soft, big, c: s * w * K.wide * .82, cy: s * C[0], ch: s * C[1] });
    }
    for (let i = 0; i < 5200 * b.rocks; i++) {
      const R = 1100 * Math.sqrt(r()), a = r() * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R, sl = ter.slope(x, z), u = r(); if (ter.base(x, z) < lake + .4 || R < 10 || u > .12 + sl * 1.1) continue;
      const big = r() < .12, s = big ? 3.2 + r() * 6.5 : .55 + r() ** 2 * 2.8, k = r() * 4 | 0; if (!free(x, z, s * .5)) continue; put({ t: 1, k, x, z, s, a: r() * 6.28, tx: (r() - .5) * .5, tz: (r() - .5) * .5, r: s * .40, w: .85 + r() * .4 });
    }
    for (let i = 0; i < (dry ? 60 : wet ? 300 : 170) * b.trees; i++) { const R = 30 + 600 * r(), a = r() * 6.283, x = Math.cos(a) * R, z = Math.sin(a) * R; if (ter.base(x, z) < lake + .7 || ter.slope(x, z) > .4 || !free(x, z, 3)) continue; put({ t: 2, x, z, s: 2.8 + r() * 2.6, a: r() * 6.28, r: .5, w: 1 }); }
    const m = new T.Matrix4(); this.slots.forEach((_, i) => { const im = this.im['imp' + i], yw = im.geometry.attributes.aYaw; let n = 0; for (const o of its) if (o.t === 0 && o.k === i && n < 9000) { yw.array[n] = o.a; m.makeScale(o.s * o.w, o.s, o.s * o.w).setPosition(o.x, o.y - .12, o.z); im.setMatrixAt(n++, m); } im.count = n; yw.needsUpdate = true; im.instanceMatrix.needsUpdate = true; });
    for (const o of its) o.m = this.mat(o, new T.Matrix4()); this.rocks = its.filter(o => o.t !== 0); this.trees = its.filter(o => o.t === 0); this.lastR = this.job = null; return this.trees;
  }
  mat(o, m) {
    const [gx, gz] = o.t ? this.ter.grad(o.x, o.z, Math.max(.6, o.s * .3)) : [0, 0], q = new T.Quaternion().setFromEuler(new T.Euler(o.tx || 0, o.a, o.tz || 0)); if (o.t) q.premultiply(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(-gx * .8, 1, -gz * .8).normalize()));
    if (o.t === 1) o.top = o.y + o.s * (this.rockTop[o.k] - SINK); return m.compose(new T.Vector3(o.x, o.y - (o.t === 1 ? o.s * SINK : o.t === 2 ? o.s * LAID : .12), o.z), q, new T.Vector3(o.s * o.w, o.s, o.s * o.w));
  }
  white(m) { return this.built === 'cold' ? 1 + WHITE * smooth(.35, .85, m.deep) : 1; }
  // ---------- the ground in one place, the same way js/ground.js paints it ----------
  noise(c, x, y) { const d = U.tNoise.value.image.data, u = x * 256 - .5, v = y * 256 - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = i & 255, b = a + 1 & 255, e = (j & 255) * 256, h = (j + 1 & 255) * 256; return lerp(lerp(d[(e + a) * 4 + c], d[(e + b) * 4 + c], f), lerp(d[(h + a) * 4 + c], d[(h + b) * 4 + c], f), g) / 255; }
  soil(x, z) {
    const t = this.ter, b = this.b, o = this.so ||= {}, S = 1024, bi = (A, w, c, e) => { const u = clamp(x / 4 + 512 + e, 0, 1022.9), v = clamp(z / 4 + 512 + e, 0, 1022.9), i = u | 0, j = v | 0, f = u - i, g = v - j, k = (j * S + i) * w + c; return lerp(lerp(A[k], A[k + w], f), lerp(A[k + S * w], A[k + S * w + w], f), g); };
    const n1 = o.n1 = this.noise(0, x / 90, z / 90), n2 = o.n2 = this.noise(1, x / 13, z / 13), n3 = o.n3 = this.noise(0, x / 410 + .3, z / 410 + .3), slope = o.slope = Math.hypot(bi(t.G, 2, 0, 0), bi(t.G, 2, 1, 0)), flow = o.flow = bi(t.flow, 1, 0, 0) / 255, cvx = (bi(t.LM, 4, 2, -.5) / 255 - .502) * 2, cvf = (bi(t.LM, 4, 3, -.5) / 255 - .502) * 2, h = t.base(x, z), lk = b.lake ?? -1e9;
    o.clump = smooth(.34, .62, this.noise(1, x / 5.3 + .4, z / 5.3) * .6 + n2 * .4); o.h = h; o.wood = t.wood ? bi(t.wood, 1, 0, -.5) / 255 : 0; const L = b.land;
    if (b.jungle) { o.deep = 1; o.wet = 1 - smooth(lk + .6, lk + 3.2, h); }
    else if (b.desert) o.deep = b.desert === 2 ? 1.4 : .62 + L[0] + flow * .55 - cvx * .45 - cvf * .5 + (n1 - .5) * 1.25 + (n2 - .5) * .75 + (n3 - .5) * .55 - slope * .55;
    else { const shore = b.lake === null ? 1 : smooth(lk + .02, lk + 1.6, h); o.deep = (1.18 - 1.35 * smooth(.28, 1.05, L[0] + cvx * .45 + cvf * .55 + (n1 - .5) * 1.05 + (n2 - .5) * .62 + (n3 - .5) * .55 + slope * .42 + o.wood * .30)) * shore + (1 - shore) * 1.2; o.grass = n2 * .45 + (1 - n1) * .35 + n3 * .25 - slope * .5 + L[1]; } return o;
  }
  // what grows in one cell of a jittered grid: always the same
  cell(K, i, j) {
    const key = (i + 32768) * 65536 + j + 32768, c = K.cells; let o = c.get(key); if (o !== undefined) return o; o = null;
    let h = Math.imul(i, 668265263) + Math.imul(j, 374761393) + Math.imul(K.id, 1274126177) + this.b.seed; h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 15, 668265263); h = (h ^ h >>> 16) >>> 0; let h2 = Math.imul(h ^ h >>> 11, 1597334677); h2 = (h2 ^ h2 >>> 15) >>> 0;
    const a = (h & 1023) / 1024, b = (h >>> 10 & 1023) / 1024, d = (h >>> 20 & 1023) / 1024, e = (h2 & 1023) / 1024, f = (h2 >>> 10 & 1023) / 1024, x = (i + a) * K.g, z = (j + b) * K.g, t = this.ter, lk = this.b.lake ?? -1e9;
    if (Math.abs(x) < 1990 && Math.abs(z) < 1990) {
      const m = this.soil(x, z); if (m.h > lk + (K.rock ? -.3 : .22) && m.slope < 1.15 && d < K.p(m, this.b)) {
        let v = 0; while (v < K.cum.length - 1 && e > K.cum[v]) v++; const s = K.s[0] + (K.s[1] - K.s[0]) * f * f * .6 + (K.s[1] - K.s[0]) * f * .4, y = t.height(x, z), [gx, gz] = t.grad(x, z, .3), k = K.tilt ?? 0, yaw = (a * 7 + e * 11) % 1 * 6.2832, l = 1 / Math.hypot(gx * k, 1, gz * k), ux = -gx * k * l, uy = l, uz = -gz * k * l, S = Math.sin(yaw), C = Math.cos(yaw);
        let rx = uy * C, ry = uz * S - ux * C, rz = -uy * S; const q = 1 / Math.hypot(rx, ry, rz); rx *= q; ry *= q; rz *= q; const fx = ry * uz - rz * uy, fy = rz * ux - rx * uz, fz = rx * uy - ry * ux, sh = s * (.86 + .28 * b) * (K.flat || 1), rr = K.R * (.55 + .45 * ((((x * 7.13 + z * 3.77) % 1) + 1) % 1)), sw = K.rock ? s * this.white(m) : s;
        o = { x, z, v, s, y, m: new Float32Array([rx * s, ry * s, rz * s, 0, ux * sh, uy * sh, uz * sh, 0, fx * sw, fy * sw, fz * sw, 0, x, y - (K.sink ?? .02) * s, z, 1]), rr, u: b };
      }
    } c.set(key, o); return o;
  }
  // ---------- around the cat everything is refreshed in small portions, never all in one frame ----------
  update(p) {
    const far = (l, d) => !l || Math.hypot(p.x - l.x, p.z - l.z) >= d, at = { x: p.x, z: p.z };
    if (far(this.last, 40)) { this.last = this.lastR = this.lastC = at; this.setTrees(p); this.setRocks(p); this.job = { k: 0, at }; while (this.job) this.sow(1e9); return; }
    if (far(this.last, 4)) { this.last = at; this.setTrees(p); return; } if (far(this.lastR, 12)) { this.lastR = at; this.setRocks(p); return; }
    if (this.job) this.sow(1.3); else if (far(this.lastC, 2.5)) { this.lastC = at; this.job = { k: 0, at }; }
  }
  // gathers the small plants of one kind after another, a millisecond or so per frame
  sow(ms) {
    const J = this.job, K = this.kinds[J.k], q = this.q.cover ?? 1, end = performance.now() + ms; if (!K) { this.job = null; return; }
    if (J.i === undefined) { const R = J.R = K.R * q + 5; J.i0 = Math.floor((J.at.x - R) / K.g); J.j0 = Math.floor((J.at.z - R) / K.g); J.n = Math.ceil(2 * R / K.g) + 1; J.i = 0; J.c = K.meshes.map(() => [0, 0]); if (K.cells.size > 26000) K.cells.clear(); if (K.rock) this.uRK.value[K.id] = K.R * q; else this.uKind.value[K.id].x = K.R * q; }
    const { x, z } = J.at, n2 = (K.near * (.6 + .4 * q)) ** 2, N = J.n * J.n, dense = this.q.dense ?? 1; let t = 0;
    for (; J.i < N; J.i++) {
      if (!(++t & 31) && performance.now() > end) return; const o = this.cell(K, J.i0 + (J.i / J.n | 0), J.j0 + J.i % J.n); if (!o || o.u > dense) continue; const d = (o.x - x) ** 2 + (o.z - z) ** 2, r = o.rr * q + 5; if (d > r * r) continue;
      const M = K.meshes[o.v], l = d > n2 && M[1] ? 1 : 0, im = M[l], c = J.c[o.v]; if (c[l] >= im.instanceMatrix.count) continue; (im.next ||= new Float32Array(im.instanceMatrix.array.length)).set(o.m, c[l]++ * 16);
    }
    K.meshes.forEach((M, v) => M.forEach((im, l) => { if (!im) return; const n = J.c[v][l], a = im.instanceMatrix; if (n) a.array.set(im.next.subarray(0, n * 16)); im.count = n; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(n, 1) * 16); a.needsUpdate = true; })); J.k++; J.i = undefined; if (J.k >= this.kinds.length) this.job = null;
  }
  put(k, L) { const i = this.im[k]; if (!i) return; const a = i.instanceMatrix.array, n = Math.min(L.length, i.instanceMatrix.count); for (let j = 0; j < n; j++) a.set(L[j].m.elements, j * 16); i.count = n; i.instanceMatrix.clearUpdateRanges(); i.instanceMatrix.addUpdateRange(0, Math.max(n, 1) * 16); i.instanceMatrix.needsUpdate = true; }
  setTrees(p) {
    const D = this.q.treeDist, L = []; for (const o of this.trees) { const d = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (d < D * D) { o.d = d; L.push(o); } } L.sort((a, b) => a.d - b.d); const F = L.length > this.q.trees ? Math.sqrt(L[this.q.trees].d) : D; L.length = Math.min(L.length, this.q.trees);
    const n = Math.min(this.q.fine, L.length), E = Math.min(L.length > n ? Math.sqrt(L[n].d) : D, F * .7); this.uNear.value = F; this.uB0.value.set(-2, -1, E - 6, E); this.uB1.value.set(E - 7, E - 2, F - 7, F + 1);
    this.slots.forEach((_, i) => { const A = [], B = [], A1 = [], B1 = []; for (const o of L) if (o.k === i) { const d = Math.sqrt(o.d); if (d < E + 5) A.push(o); if (d > E - 12) B.push(o); (d < E ? A1 : B1).push(o); } this.put('leaf' + i, A); this.put('leafB' + i, B); this.put('trunk' + i, A1); this.put('trunkB' + i, B1); });
  }
  setRocks(p) {
    const hi = [[], [], [], []], lo = [[], [], [], []], lg = [], s = (a, b) => a.d - b.d, Q = this.q.fine > 20 ? 1 : .6; for (const o of this.rocks) { const d = o.d = (o.x - p.x) ** 2 + (o.z - p.z) ** 2; if (!o.seen && d < 4e5) { o.seen = 1; const k = this.white(this.soil(o.x, o.z)), e = o.m.elements; for (let i = 8; i < 11; i++) e[i] *= k; } if (o.t === 2) { if (d < 150 ** 2) lg.push(o); } else if (d < (Q * (16 + 16 * o.s)) ** 2) hi[o.k].push(o); else if (d < Math.min(620, 90 + 190 * o.s) ** 2) lo[o.k].push(o); }
    for (let k = 0; k < 4; k++) { if (hi[k].length > 240) lo[k].push(...hi[k].sort(s).splice(240)); if (lo[k].length > 1100) lo[k].sort(s); this.put('rock' + k, hi[k]); this.put('rockB' + k, lo[k]); } if (lg.length > 60) lg.sort(s); this.put('log', lg);
  }
  // ---------- questions the game asks ----------
  // push a circle out of trunks and boulders; returns true when touching
  collide(p, rad, skipLow = 0, eye = 0) {
    let hit = null; for (let i = -1; i < 2; i++)for (let j = -1; j < 2; j++)for (const o of this.grid.get(this.key(p.x + i * 16, p.z + j * 16)) || []) {
      if (o.t === 2) { // a fallen trunk is long and thin
        if (skipLow && o.y + .25 < p.y + skipLow) continue; const ax = Math.cos(o.a), az = -Math.sin(o.a), t = clamp((p.x - o.x) * ax + (p.z - o.z) * az, -o.s * .47, o.s * .47), dx = p.x - o.x - ax * t, dz = p.z - o.z - az * t, d = Math.hypot(dx, dz), R = o.s * .075 + rad; if (d < R && d > 1e-4) { p.x += dx / d * (R - d); p.z += dz / d * (R - d); hit = o; } continue;
      }
      if (o.t === 1 && o.s < .8 || o.soft) continue; if (skipLow && o.t === 1 && o.top < p.y + skipLow) continue; const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), R = o.r * (eye && o.big ? 1.4 : 1) + rad; if (d < R && d > 1e-4) { p.x = o.x + dx / d * R; p.z = o.z + dz / d * R; hit = o; }
    } return hit;
  }
  // a stone seen from above: the height of its top over a small square grid
  relief(g) {
    if (g.relief) return g.relief; g.computeBoundingBox(); const { min, max } = g.boundingBox, n = 22, H = new Float32Array(n * n), P = g.attributes.position, I = g.index.array, sx = (n - 1) / (max.x - min.x), sz = (n - 1) / (max.z - min.z);
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]].map(i => [(P.getX(i) - min.x) * sx, P.getY(i), (P.getZ(i) - min.z) * sz]), D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(D) < 1e-9) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(a[2], b[2], c[2]))); j <= Math.min(n - 1, Math.max(a[2], b[2], c[2])); j++) for (let i = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); i <= Math.min(n - 1, Math.max(a[0], b[0], c[0])); i++) {
        const u = ((b[2] - c[2]) * (i - c[0]) + (c[0] - b[0]) * (j - c[2])) / D, v = ((c[2] - a[2]) * (i - c[0]) + (a[0] - c[0]) * (j - c[2])) / D, w = 1 - u - v; if (u > -.001 && v > -.001 && w > -.001) H[j * n + i] = Math.max(H[j * n + i], u * a[1] + v * b[1] + w * c[1]);
      }
    } return g.relief = { n, H, x: min.x, z: min.z, sx, sz };
  }
  // height of the stones above the ground at one point, for paws that step on them
  step(x, z) {
    let top = 0; const on = (g, e, deep) => {
      const R = this.relief(g), dx = x - e[12], dz = z - e[14], u = ((dx * e[0] + dz * e[2]) / (e[0] * e[0] + e[1] * e[1] + e[2] * e[2]) - R.x) * R.sx, v = ((dx * e[8] + dz * e[10]) / (e[8] * e[8] + e[9] * e[9] + e[10] * e[10]) - R.z) * R.sz, n = R.n; if (!(u >= 0 && v >= 0 && u < n - 1 && v < n - 1)) return;
      const i = u | 0, j = v | 0, f = u - i, q = v - j, H = R.H, k = j * n + i, h = lerp(lerp(H[k], H[k + 1], f), lerp(H[k + n], H[k + n + 1], f), q); if (h <= deep) return; top = Math.max(top, e[13] + (u / R.sx + R.x) * e[1] + h * e[5] + (v / R.sz + R.z) * e[9] - this.ter.height(x, z));
    };
    for (const K of this.kinds || []) { if (!K.rock) continue; const r = K.s[1] * (K.cast ? .5 : .075), a = Math.floor((x - r) / K.g), b = Math.floor((x + r) / K.g), c = Math.floor((z - r) / K.g), d = Math.floor((z + r) / K.g), w = this.q.dense ?? 1; for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) { const o = this.cell(K, i, j); if (o && o.u <= w) on(K.meshes[o.v][0].geometry, o.m, K.sink); } }
    for (const o of this.grid.get(this.key(x, z)) || []) if (o.t === 1 && Math.abs(o.x - x) < o.s && Math.abs(o.z - z) < o.s) on(this.im['rock' + o.k].geometry, o.m.elements, SINK);
    return top;
  }
  // a walking animal goes around a stone that is too high to step on: a gentle push to the side, never a stop. half: half the body length, low: what it steps over
  skirt(p, yaw, half, rad, low, k) {
    const s = Math.sin(yaw), c = Math.cos(yaw); let push = 0; for (const K of this.kinds || []) { if (!K.rock || !K.cast) continue; const r = half + K.s[1] * .5 + rad, w = this.q.dense ?? 1, b = Math.floor((p.x + r) / K.g), d = Math.floor((p.z + r) / K.g); for (let i = Math.floor((p.x - r) / K.g); i <= b; i++) for (let j = Math.floor((p.z - r) / K.g); j <= d; j++) {
      const o = this.cell(K, i, j); if (!o || o.u > w) continue; const g = this.relief(K.meshes[o.v][0].geometry); if (((g.top ||= Math.max(...g.H)) - K.sink) * o.s < low) continue;
      const dx = o.x - p.x, dz = o.z - p.z, R = o.s * .38 + rad, f = dx * s + dz * c, l = dx * c - dz * s; if (Math.abs(f) > half + R || Math.abs(l) >= R) continue; const e = (l > 0 ? -1 : 1) * (R - Math.abs(l)); if (Math.abs(e) > Math.abs(push)) push = e;
    } }
    if (push) { push = clamp(push * k, -.03, .03); p.x += c * push; p.z -= s * push; }
  }
  cover(p, d = 2.2) { let c = 0; for (let i = -1; i < 2; i++)for (let j = -1; j < 2; j++)for (const o of this.grid.get(this.key(p.x + i * 16, p.z + j * 16)) || []) { const q = Math.hypot(p.x - o.x, p.z - o.z) - o.r; if (q < d) c = Math.max(c, 1 - q / d); } return c; }
  // leaves and tall grass to hide in
  thicket(p) { let c = 0; for (const K of this.kinds || []) { if (!K.hide) continue; const i = Math.floor(p.x / K.g), j = Math.floor(p.z / K.g); for (let a = -1; a < 2; a++)for (let b = -1; b < 2; b++) { const o = this.cell(K, i + a, j + b); if (o) c = Math.max(c, (1 - Math.max(0, Math.hypot(p.x - o.x, p.z - o.z) - o.s * K.hide * .5) / 1.2) * Math.min(1, o.s * K.hide * 1.5)); } } return c; }
  // how far the camera end of the line a-b has to slide sideways for a clear view of a; keep: side to prefer
  aside(a, b, keep) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L; let best = 0; const k = Math.sign(keep.x * nx + keep.z * nz);
    for (let i = -1; i < 2; i++)for (let j = -1; j < 2; j++)for (const o of this.grid.get(this.key(a.x + i * 16, a.z + j * 16)) || []) {
      if (o.t === 2 || o.t === 1 && (o.s < 1.2 || o.top < Math.min(a.y, b.y)) || o.soft) continue; const u = (o.x - a.x) * dx / L + (o.z - a.z) * dz / L; if (u < .5 || u > L + .3) continue;
      const p = (o.x - a.x) * nx + (o.z - a.z) * nz, R = o.r * (o.big ? 1.4 : 1) + .32; if (Math.abs(p) >= R) continue; const sd = Math.abs(p) < R * .8 && k ? k : p > 0 ? -1 : 1, e = (p + sd * R) * L / Math.max(u, L * .3); if (Math.abs(e) > Math.abs(best)) best = e;
    }
    best = clamp(best, -3.2, 3.2); return [nx * best, nz * best];
  }
  // how high the camera at b must be to see the cat at a (its back at height y) over a fallen trunk that lies between them
  over(a, y, b) {
    let up = -1e9; const dx = b.x - a.x, dz = b.z - a.z; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of this.grid.get(this.key(a.x + i * 16, a.z + j * 16)) || []) {
      if (o.t !== 2) continue; const ax = Math.cos(o.a), az = -Math.sin(o.a), D = dx * az - dz * ax; if (Math.abs(D) < .05) continue; const ex = o.x - a.x, ez = o.z - a.z, t = (ex * az - ez * ax) / D, u = (ex * dz - ez * dx) / D;
      if (t < .08 || t > 1.15 || Math.abs(u) > o.s * .5 + .25) continue; up = Math.max(up, Math.min(y + (this.ter.base(o.x + ax * u, o.z + az * u) + o.s * .13 + .05 - y) / Math.min(t, 1), b.y + 1.6));
    } return up;
  }
  // is a trunk or boulder standing between two points?
  blocked(a, b) { const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz), n = Math.ceil(L / 8), seen = new Set(); for (let k = 0; k <= n; k++) { const x = a.x + dx * k / n, z = a.z + dz * k / n; for (const o of this.grid.get(this.key(x, z)) || []) { if (seen.has(o) || o.t === 2 || o.t === 1 && o.s < 1.8 || o.soft) continue; seen.add(o); const t = ((o.x - a.x) * dx + (o.z - a.z) * dz) / (L * L); if (t < .02 || t > .97) continue; const px = a.x + dx * t - o.x, pz = a.z + dz * t - o.z; if (px * px + pz * pz < (o.r * (o.big ? 1.5 : 1.1)) ** 2) return true; } } return false; }
}
