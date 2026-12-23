// The trees of Tel Aviv, grown and painted here: boulevard ficus with hanging roots, sycamore fig, poinciana, jacaranda, tipuana, washingtonia
import * as THREE from 'three';
import { shared } from './build.js';
import { Pool } from './life.js';
import { VX, HZ, SQ } from './city.js';

const rng = s => () => ((s = Math.imul(s ^ s >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0, (s ^ s >>> 13) >>> 0) / 4294967296);
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

/* ---------- leaf atlas: 4 x 3 painted cells ---------- */
const CW = 512, COLS = 4, ROWS = 3;
function atlas() {
  const c = document.createElement('canvas'); c.width = CW * COLS; c.height = CW * ROWS; const x = c.getContext('2d', { willReadFrequently: true }), avg = [];
  const cell = (k, base, seed, draw) => { avg[k] = base; x.save(); x.beginPath(); x.rect(k % COLS * CW, (k / COLS | 0) * CW, CW, CW); x.clip(); x.translate(k % COLS * CW + CW / 2, (k / COLS | 0) * CW + CW / 2); draw(rng(seed)); x.restore(); };
  const leaf = (X, Y, a, l, w, h, s, L, vein = .5) => { x.save(); x.translate(X, Y); x.rotate(a); const g = x.createLinearGradient(0, -w / 2, 0, w / 2); g.addColorStop(0, `hsl(${h},${s}%,${L + 6}%)`); g.addColorStop(.49, `hsl(${h},${s}%,${L + 1}%)`); g.addColorStop(.51, `hsl(${h},${s}%,${L - 5}%)`); g.addColorStop(1, `hsl(${h},${s}%,${L}%)`); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(l * .22, -w * .66, l * .68, -w * .58, l, 0); x.bezierCurveTo(l * .68, w * .58, l * .22, w * .66, 0, 0); x.fill(); if (vein) { x.strokeStyle = `hsla(${h - 8},${s}%,${L + 17}%,${vein})`; x.lineWidth = Math.max(1, l * .022); x.beginPath(); x.moveTo(0, 0); x.lineTo(l * .92, 0); x.stroke(); } x.restore(); };
  // twigs fanning out from the middle, leaves alternate along them
  const twigs = (R, n, len, step, put, wood) => { for (let i = 0; i < n; i++) { let a = i / n * 6.283 + (R() - .5) * .5, r = 20 + R() * 120, X = Math.cos(a) * r, Y = Math.sin(a) * r; a += (R() - .5) * 2.6; let L = len * (.40 + R() * .30); { const ex = X + Math.cos(a) * L, ey = Y + Math.sin(a) * L, m = Math.hypot(ex, ey); if (m > 205) { X -= Math.cos(a) * (m - 205); Y -= Math.sin(a) * (m - 205); } } const bend = (R() - .5) * .16, t0 = i / n, pts = [[X, Y, a]]; for (let d = 0; d < L; d += step) { a += bend * step / 20; X += Math.cos(a) * step; Y += Math.sin(a) * step; pts.push([X, Y, a]); } x.strokeStyle = wood; x.lineWidth = 3; x.beginPath(); pts.forEach((p, j) => j ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.stroke(); pts.forEach((p, j) => put(p[0], p[1], p[2], j, j / pts.length, t0)); } };
  const ficus = (h, s, L0, l, w, n) => R => { for (let pass = 0; pass < 2; pass++) twigs(R, n, 212, 21, (X, Y, a, j, u) => { const d = L0 - 5 + pass * 9 + u * 5 + (R() - .5) * 13; leaf(X, Y, a + (j % 2 ? 1 : -1) * (.7 + R() * .5), l * (.75 + R() * .4), w * (.8 + R() * .3), h + (R() - .5) * 14, s, d, .4); }, 'hsl(35,18%,28%)'); };
  cell(0, [38, 58, 24], 11, ficus(98, 42, 19, 45, 22, 13)); cell(1, [62, 86, 32], 12, ficus(88, 46, 29, 42, 20, 12));
  const fern = (h, s, L0) => R => { for (let pass = 0; pass < 2; pass++) twigs(R, 9, 226, 19, (X, Y, a, j, u) => { for (const e of [-1, 1]) { const A = a + e * 1.15, l = 46 * Math.sin(Math.PI * clamp(.14 + u * .8)) + 8, q = L0 - 4 + pass * 9 + (R() - .5) * 13; x.strokeStyle = `hsl(${h},${s}%,${q - 5}%)`; x.lineWidth = 1.2; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(A) * l, Y + Math.sin(A) * l); x.stroke(); for (let d = 5; d < l; d += 6.2) for (const f of [-1, 1]) leaf(X + Math.cos(A) * d, Y + Math.sin(A) * d, A + f * 1.05, 11.5, 5.6, h + (R() - .5) * 12, s, q, 0); } }, `hsl(${h},25%,30%)`); };
  cell(2, [66, 92, 36], 13, fern(92, 44, 25));
  const petals = (X, Y, r, n, h, s, L, R, k = .62) => { const a0 = R() * 6.28; for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.283; leaf(X, Y, a, r, r * k * 1.5, h + (R() - .5) * 8, s, L + (R() - .5) * 9, .25); } };
  cell(3, [176, 44, 18], 14, R => { fern(92, 42, 22)(R); for (let i = 0; i < 46; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 208, X = Math.cos(a) * d, Y = Math.sin(a) * d; petals(X, Y, 27 + R() * 9, 5, 10, 86, 37 + i / 46 * 14, R); x.strokeStyle = '#ffd9a0'; x.lineWidth = 1.2; for (let q = 0; q < 4; q++) { const e = R() * 6.28; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(e) * 13, Y + Math.sin(e) * 13); x.stroke(); } } });
  cell(4, [112, 88, 168], 15, R => { for (let i = 0; i < 17; i++) { const a0 = R() * 6.283, d0 = Math.sqrt(R()) * 150, X0 = Math.cos(a0) * d0, Y0 = Math.sin(a0) * d0, a = a0 + (R() - .5) * 1.6; for (let j = 0; j < 17; j++) { const u = j / 17, w = 34 * (1 - u) + 7, X = X0 + Math.cos(a) * u * 84 + (R() - .5) * w * 1.7, Y = Y0 + Math.sin(a) * u * 84 + (R() - .5) * w * 1.7; leaf(X, Y, a + (R() - .5) * 2.4, 22 + R() * 7, 15, 262 + (R() - .5) * 16, 44, 47 + i / 17 * 16 + (R() - .5) * 12, .3); } } });
  const pinn = (h, s, L0) => R => { for (let pass = 0; pass < 2; pass++) twigs(R, 11, 218, 20, (X, Y, a, j) => { for (const e of [-1, 1]) leaf(X, Y, a + e * (1.0 + R() * .2), 40 + R() * 8, 18, h + (R() - .5) * 12, s, L0 - 4 + pass * 9 + (R() - .5) * 13, .35); }, 'hsl(80,25%,30%)'); };
  cell(5, [70, 102, 36], 16, pinn(90, 46, 25)); cell(6, [150, 128, 34], 17, R => { pinn(88, 46, 25)(R); for (let i = 0; i < 52; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * 205; petals(Math.cos(a) * d, Math.sin(a) * d, 15 + R() * 6, 4, 46, 88, 50 + R() * 9, R, .8); } });
  cell(7, [66, 82, 36], 18, R => { for (let pass = 0; pass < 2; pass++) twigs(R, 9, 196, 34, (X, Y, a, j) => leaf(X, Y, a + (j % 2 ? 1 : -1) * (.7 + R() * .4), 58 + R() * 14, 47, 84 + (R() - .5) * 14, 34, 19 + pass * 9 + (R() - .5) * 11, .7), 'hsl(35,22%,32%)'); });
  // fan leaves of the washingtonia: the stalk enters at the bottom centre
  const fan = (h, s, L0, dry) => R => { const Y0 = 200; for (let i = 0; i < 46; i++) { const u = i / 45 * 2 - 1, a = -Math.PI / 2 + u * (dry ? .95 : 1.75), l = (dry ? 400 : 330) * (1 - .22 * u * u) * (.93 + R() * .1); x.save(); x.translate(0, Y0); x.rotate(a); const L = L0 + (i % 2 ? 6 : -4) + (R() - .5) * 6; x.fillStyle = `hsl(${h + (R() - .5) * 8},${s}%,${L}%)`; x.beginPath(); x.moveTo(0, -2); x.quadraticCurveTo(l * .5, -13, l * .72, -7); x.lineTo(l, (R() - .5) * 26); x.lineTo(l * .72, 7); x.quadraticCurveTo(l * .5, 13, 0, 2); x.fill(); x.strokeStyle = `hsla(${h},${s}%,${L + 15}%,.6)`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(6, 0); x.lineTo(l * .8, 0); x.stroke(); x.restore(); } };
  cell(8, [72, 96, 38], 19, fan(86, 40, 27)); cell(9, [122, 96, 60], 20, fan(33, 34, 40, true));
  const W = c.width, H = c.height, d = x.getImageData(0, 0, W, H).data; for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) { const i = (y * W + X) * 4; if (d[i + 3] < 24) { const q = avg[(y / CW | 0) * COLS + (X / CW | 0)] || [60, 80, 30]; d[i] = q[0]; d[i + 1] = q[1]; d[i + 2] = q[2]; } }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), W, H); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ---------- geometry buffers ---------- */
class Mesh_ {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  v(x, y, z, a, b, c, u, v, r, g, l) { this.p.push(x, y, z); this.n.push(a, b, c); this.u.push(u, v); this.c.push(r, g, l); return this.p.length / 3 - 1; }
  geo() { const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.u, 2)); g.setAttribute('color', F(this.c, 3)); g.setIndex(this.i); return g; }
}
const uvOf = (k, a, b) => [(k % COLS + .008 + a * .984) / COLS, ((k / COLS | 0) + .008 + b * .984) / ROWS];
function card(M, p, N, s, k, nr, sh, R) { // a square sprig, shaded with the normal of the crown it belongs to
  const n = N.clone().add(V(R() - .5, R() - .5, R() - .5).multiplyScalar(1.5)).normalize(), A = V(R() - .5, R() - .5, R() - .5).cross(n).normalize(), B = n.clone().cross(A), o = [], w = nr.clone().addScaledVector(n.dot(nr) < 0 ? n.negate() : n, .35).normalize();
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [u, v] = uvOf(k, a * .5 + .5, b * .5 + .5); o.push(M.v(p.x + (A.x * a + B.x * b) * s, p.y + (A.y * a + B.y * b) * s, p.z + (A.z * a + B.z * b) * s, w.x, w.y, w.z, u, v, sh, sh, sh)); } M.i.push(o[0], o[1], o[2], o[0], o[2], o[3]);
}

/* ---------- growth: branches chase the light through the crown (space colonisation) ---------- */
function grow(sp, seed) {
  const R = rng(seed), C = sp.c, cl = []; // lumps of foliage on the crown's shell
  for (let t = 0; cl.length < sp.lumps && t < 4000; t++) { const a = R() * 6.283, e = R() * (1 - sp.under) + sp.under, y = e, h = Math.sqrt(Math.max(0, 1 - y * y)), r = .70 + R() * .22, p = V(Math.cos(a) * h * C.r * r, C.y + y * C.h * (.78 + R() * .2), Math.sin(a) * h * C.r * r); if (cl.some(q => q.distanceTo(p) < sp.lump * (t < 2000 ? 1.05 : .75))) continue; cl.push(p); }
  const pts = []; for (const q of cl) for (let i = 0; i < sp.den; i++) { const v = V(R() - .5, R() - .5, R() - .5).normalize().multiplyScalar(sp.lump * Math.cbrt(R())); v.y *= .72; pts.push({ p: q.clone().add(v), d: 1e9, n: null, q }); }
  const N = [], add = (p, par) => { const o = { p, par, k: [], r: 0 }; if (par) par.k.push(o); N.push(o); return o; }, st = .34;
  for (let s = 0; s < sp.stems; s++) { const a = s / sp.stems * 6.283 + R() * .7, out = sp.stems > 1 ? sp.base : 0; let p = V(Math.cos(a) * out, -.05, Math.sin(a) * out), o = add(p, null); const top = sp.fork * (.88 + R() * .24), wob = R() * 6.28; for (let y = st; y < top; y += st) { const u = y / top; p = V(Math.cos(a) * out * (1 - .45 * u + 1.4 * u * u * u) + Math.sin(y * 1.1 + wob) * sp.bend * u, y, Math.sin(a) * out * (1 - .45 * u + 1.4 * u * u * u) + Math.cos(y * .9 + wob) * sp.bend * u); o = add(p, o); } }
  let fresh = N.slice(); for (let it = 0; it < 90 && pts.length; it++) {
    for (const q of pts) for (const o of fresh) { if (o.p.y < sp.fork * .72) continue; const d = o.p.distanceToSquared(q.p); if (d < q.d) { q.d = d; q.n = o; } }
    const pull = new Map(); for (const q of pts) { if (!q.n) continue; let e = pull.get(q.n); if (!e) pull.set(q.n, e = V(0, 0, 0)); e.addScaledVector(q.p.clone().sub(q.n.p).normalize(), 1); }
    fresh = []; for (const [o, d] of pull) { d.normalize().add(V((R() - .5) * .55, (R() - .5) * .45 + sp.up, (R() - .5) * .55)); if (o.par) d.addScaledVector(o.p.clone().sub(o.par.p).normalize(), .55); d.normalize(); if (o.k.some(k => k.p.clone().sub(o.p).normalize().dot(d) > .93)) { for (const q of pts) if (q.n == o) q.dead = (q.dead || 0) + 1; continue; } fresh.push(add(o.p.clone().addScaledVector(d, st), o)); }
    for (let i = pts.length - 1; i >= 0; i--) { const q = pts[i]; if (q.dead > 2 || fresh.some(o => o.p.distanceToSquared(q.p) < .2)) pts.splice(i, 1); } if (!fresh.length) break; }
  for (let i = N.length - 1; i >= 0; i--) { const o = N[i]; o.r = o.k.length ? Math.pow(o.k.reduce((s, k) => s + Math.pow(k.r, 2.25), 0), 1 / 2.25) : .011; o.k.sort((a, b) => b.r - a.r); }
  const top = Math.max(...N.filter(o => !o.par).map(o => o.r)), e = Math.log(sp.r / .011) / Math.log(top / .011); for (const o of N) o.r = .011 * Math.pow(o.r / .011, e);
  for (let k = 0; k < 2; k++) for (const o of N) if (o.par && o.k[0]) o.p.lerp(o.par.p.clone().add(o.k[0].p).multiplyScalar(.5), .45);
  return { N, cl, sp, seed };
}
const bark = (M, path, sides, col, sp, flute, cap) => { // path: [{p, r}] from thick to thin
  const n = path.length; if (n < 2) return; const tile = Math.max(1, Math.round(path[0].r * 6.283 / .62)); let T = V(0, 1, 0), X = V(1, 0, 0), len = 0, prev = null;
  for (let i = 0; i < n; i++) { const { p, r } = path[i], t = path[Math.min(n - 1, i + 1)].p.clone().sub(path[Math.max(0, i - 1)].p).normalize(); if (!i) { X = Math.abs(t.y) > .9 ? V(1, 0, 0) : V(0, 1, 0); } X.addScaledVector(t, -X.dot(t)).normalize(); T = t; const Y = T.clone().cross(X), row = []; if (i) len += p.distanceTo(path[i - 1].p);
    for (let s = 0; s <= sides; s++) { const a = s / sides * 6.28318, f = flute ? flute(p, a, i) : 1, q = r * f, cx = Math.cos(a), sy = Math.sin(a), nx = X.x * cx + Y.x * sy, ny = X.y * cx + Y.y * sy, nz = X.z * cx + Y.z * sy, k = clamp((flute ? .52 + .48 * (f - .82) / .36 : 1), .45, 1) * mix(.62, 1, sm(0, .5, p.y)) * (p.y > sp.fork ? .82 : 1); row.push(M.v(p.x + nx * q, p.y + ny * q, p.z + nz * q, nx, ny, nz, s / sides * tile, len / .62, col[0] * k, col[1] * k, col[2] * k)); }
    if (prev) for (let s = 0; s < sides; s++) M.i.push(prev[s], prev[s + 1], row[s], prev[s + 1], row[s + 1], row[s]); prev = row; } };
function wood(T, min, sides, skip, roots) {
  const { N, sp } = T, M = new Mesh_(), R = rng(T.seed + 5), chain = (o, par) => { const path = par ? [{ p: par.p, r: Math.min(par.r, o.r * 1.12) }] : []; let k = 0; for (let q = o; q && q.r >= min; q = q.k[0]) { if (k++ % skip == 0 || !q.k[0] || q.k[0].r < min) path.push(q); for (const c of q.k.slice(1)) if (c.r >= min) chain(c, q); } const big = path[0]?.r > .12, ph = R() * 6.28; bark(M, path, big ? sides : Math.max(3, Math.round(sides * (path[0]?.r > .05 ? .62 : .45))), sp.bark, sp, big && sides > 6 ? (p, a) => { const g = sm(sp.fork * 1.6, 0, p.y), fl = sm(.75, 0, p.y); return 1 + g * sp.flute * (Math.cos(a * 5 + ph) * .6 + Math.cos(a * 3 + ph * 2 + p.y * .7) * .4) + fl * (.30 + .34 * Math.max(0, Math.cos(a * 4 + ph))); } : big ? p => 1 + sm(.75, 0, p.y) * .4 : null); };
  for (const o of N) if (!o.par) chain(o, null);
  if (roots && sp.roots) { // aerial roots: strands from the limbs, a few thick ones already rooted beside the trunk
    const L = N.filter(o => o.r > .055 && o.r < .2 && o.p.y > sp.fork && Math.hypot(o.p.x, o.p.z) < 2.6); for (let i = 0; i < sp.roots && L.length; i++) { const o = L[R() * L.length | 0], far = Math.hypot(o.p.x, o.p.z), m = 1 + R() * 3 | 0; if (far < .95 && R() < .35) { const f = V(o.p.x * .7, -.05, o.p.z * .7), l = f.length(); if (l > .62) f.multiplyScalar(.62 / l), f.y = -.05; const pa = []; for (let k = 0; k <= 6; k++) pa.push({ p: o.p.clone().lerp(f, k / 6).add(V(Math.sin(k + i) * .03, 0, Math.cos(k * 1.3 + i) * .03)), r: .030 + .012 * Math.abs(k / 3 - 1) }); bark(M, pa, 5, sp.bark, sp); } else for (let j = 0; j < m; j++) { const s = V(o.p.x + (R() - .5) * .22, o.p.y, o.p.z + (R() - .5) * .22), l = Math.min(o.p.y - 2.65, .5 + R() * 1.7); if (l < .3) continue; const pa = []; for (let k = 0; k <= 3; k++) pa.push({ p: V(s.x + (R() - .5) * .05, s.y - l * k / 3, s.z + (R() - .5) * .05), r: .011 * (1 - k / 3.6) + .002 }); bark(M, pa, 3, [sp.bark[0] * .8, sp.bark[1] * .66, sp.bark[2] * .52], sp); } } }
  return M.geo();
}
function leaves(T, n, size) {
  const { N, cl, sp } = T, R = rng(T.seed + 9), M = new Mesh_(), S = N.filter(o => o.r < sp.tw && o.p.y > sp.fork), C = V(0, sp.c.y, 0); if (!S.length) return M.geo();
  for (let i = 0; i < n; i++) { const o = S[(i + R()) / n * S.length | 0], v = V(R() - .5, R() - .5, R() - .5).normalize().multiplyScalar(sp.fluff * Math.cbrt(R())), p = o.p.clone().add(v); let q = cl[0], b = 1e9; for (const c of cl) { const d = c.distanceToSquared(p); if (d < b) { b = d; q = c; } }
    const w = p.clone().sub(C); w.set(w.x / sp.c.r, w.y / sp.c.h, w.z / sp.c.r); const e = w.length(), l = p.clone().sub(q), lu = l.y / sp.lump, le = l.length() / sp.lump, nr = w.clone().normalize().multiplyScalar(.75).addScaledVector(l.normalize(), .75 * Math.min(1, le)).add(V(0, .35, 0)).normalize();
    const sh = mix(.42, 1, sm(.35, .98, e)) * mix(.62, 1, sm(-.75, .55, lu)) * mix(.7, 1, sm(-.5, .5, w.y)) * (.88 + R() * .24), t = R(), fl = R() < sp.fl * sm(-.1, .55, lu * .7 + w.y * .55) * sm(.45, .9, e); if (p.y < 2.55) p.y = 2.55 + R() * .3; card(M, p, nr, size * (.78 + R() * .44), fl ? sp.fk : t < sp.mixK ? sp.lk[1] : sp.lk[0], nr, fl ? Math.min(1, sh * 1.15) : sh, R); }
  return M.geo();
}
const SP = {
  ficus: { c: { y: 5.7, r: 4.7, h: 3.7 }, lumps: 46, lump: 1.18, under: -.42, den: 11, stems: 5, base: .24, fork: 2.15, bend: .05, up: .05, r: .235, flute: .20, roots: 46, tw: .032, fluff: .54, fl: 0, fk: 0, lk: [0, 1], mixK: .26, bark: [.40, .36, .305], n: 3300, s: .33 },
  ficus2: { c: { y: 6.1, r: 4.5, h: 3.9 }, lumps: 44, lump: 1.2, under: -.36, den: 11, stems: 3, base: .2, fork: 2.5, bend: .10, up: .06, r: .285, flute: .22, roots: 34, tw: .032, fluff: .54, fl: 0, fk: 0, lk: [0, 1], mixK: .2, bark: [.37, .335, .29], n: 3300, s: .33 },
  sycamore: { c: { y: 5.3, r: 5.4, h: 3.6 }, lumps: 38, lump: 1.18, under: -.30, den: 10, stems: 2, base: .16, fork: 1.75, bend: .10, up: .02, r: .42, flute: .17, roots: 0, tw: .034, fluff: .54, fl: 0, fk: 0, lk: [7, 7], mixK: 0, bark: [.45, .335, .20], n: 2900, s: .36 },
  poinciana: { c: { y: 5.0, r: 5.0, h: 2.3 }, lumps: 40, lump: 1.0, under: .22, den: 10, stems: 1, base: 0, fork: 2.3, bend: .12, up: -.02, r: .31, flute: .10, roots: 0, tw: .03, fluff: .55, fl: .80, fk: 3, lk: [2, 2], mixK: 0, bark: [.42, .375, .315], n: 3000, s: .34 },
  jacaranda: { c: { y: 5.9, r: 3.9, h: 4.1 }, lumps: 38, lump: 1.02, under: -.25, den: 10, stems: 1, base: 0, fork: 2.35, bend: .14, up: .10, r: .27, flute: .07, roots: 0, tw: .03, fluff: .58, fl: .92, fk: 4, lk: [2, 2], mixK: 0, bark: [.275, .225, .18], n: 2700, s: .32 },
  tipuana: { c: { y: 6.4, r: 4.9, h: 4.0 }, lumps: 44, lump: 1.12, under: -.28, den: 10, stems: 1, base: 0, fork: 2.5, bend: .13, up: .05, r: .34, flute: .09, roots: 0, tw: .03, fluff: .54, fl: .34, fk: 6, lk: [5, 5], mixK: 0, bark: [.255, .21, .17], n: 3100, s: .34 }
};
/* washingtonia: a slim ringed trunk, a skirt of dry leaves and a round head of fans */
function washingtonia(l) {
  const R = rng(77), W = new Mesh_(), L = new Mesh_(), H = 11, sp = { fork: 99 }, path = [], n = [26, 9, 4][l]; for (let i = 0; i <= n; i++) { const u = i / n; path.push({ p: V(Math.sin(u * 2.2) * .16, u * H - .05, Math.sin(u * 1.4 + 1) * .12 - .1), r: .185 - .05 * u + .15 * Math.pow(1 - u, 9) + (l ? 0 : (i % 2) * .008) }); } bark(W, path, [12, 7, 4][l], [.36, .295, .225], sp); const top = path[n].p.clone();
  const fan = (yaw, pit, stalk, s, k, sh, droop) => { const d = V(Math.cos(yaw) * Math.cos(pit), Math.sin(pit), Math.sin(yaw) * Math.cos(pit)), side = V(-Math.sin(yaw), 0, Math.cos(yaw)), b = top.clone().addScaledVector(d, stalk), up = side.clone().cross(d).normalize(); if (up.y < 0 && pit > -.9) up.negate();
    if (!l && k == 8) { const a = [], c = [.55 * sh, .62 * sh, .30 * sh]; const [u, v] = uvOf(8, .5, .55); for (const [q, e] of [[top, -.025], [top, .025], [b, .015], [b, -.015]]) a.push(L.v(q.x + side.x * e, q.y, q.z + side.z * e, up.x, up.y, up.z, u, v, ...c)); L.i.push(a[0], a[1], a[2], a[0], a[2], a[3]); }
    const seg = l == 2 ? 1 : 3, wid = l == 2 ? 1 : 2; let prev = null; for (let i = 0; i <= seg; i++) { const t = i / seg, row = []; for (let j = 0; j <= wid; j++) { const e = j / wid * 2 - 1, p = b.clone().addScaledVector(d, (t - .1) * s * 1.6).addScaledVector(side, e * s * .8).addScaledVector(up, -Math.abs(e) * s * .22 * (k == 8 ? 1 : 1.5)).add(V(0, -t * t * s * droop, 0)), [u, v] = uvOf(k, j / wid, 1 - t * .98), nr = up.clone().multiplyScalar(.6).addScaledVector(d, .6).add(V(0, .3, 0)).normalize(), h = sh * mix(.7, 1, t); row.push(L.v(p.x, p.y, p.z, nr.x, nr.y, nr.z, u, v, h, h, h)); } if (prev) for (let j = 0; j < wid; j++) L.i.push(prev[j], prev[j + 1], row[j + 1], prev[j], row[j + 1], row[j]); prev = row; } };
  const m = [54, 34, 18][l]; for (let i = 0; i < m; i++) { const u = (i + .5) / m; fan(i * 2.39996, mix(1.35, -.62, Math.pow(u, .8)) + (R() - .5) * .16, .75 + .35 * u + R() * .12, .98 * [1, 1.12, 1.4][l], 8, mix(1, .62, u) * (.9 + R() * .15), .16 + .4 * u); }
  const dn = [46, 24, 10][l]; for (let i = 0; i < dn; i++) { const u = i / dn, y = top.y; top.y = y - .15 - u * 1.9; fan(i * 2.39996, -1.18 - R() * .22, .16, .74 * [1, 1.15, 1.5][l], 9, (.62 + R() * .3) * (1 - u * .25), .05); top.y = y; } return { wood: W.geo(), leaf: L.geo() };
}

/* ---------- materials ---------- */
const FADE = (a, b) => `{ float vd=length(vViewPosition); if(vd<${b}&&fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))>smoothstep(${a},${b},vd)) discard; }`;
const swayV = s => { s.uniforms.uTime = shared.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vLo;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\n { vec3 o=instanceMatrix[3].xyz; float h=max(0.,position.y-2.); float w=sin(uTime*1.3+o.x*.13+o.z*.17+position.x*.6)+.5*sin(uTime*3.1+position.z*1.7+o.x); transformed.xz+=w*h*.0036; transformed.y+=w*h*.0014; }\n#endif`).replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\n vLo=(instanceMatrix*vec4(position,1.)).xyz;\n#else\n vLo=position;\n#endif'); };
const LAMPS = '\n totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.60,.29)*texture2D(uLamp,(vLo.xz+720.)/1440.).r*uNight*.95*smoothstep(9.2,4.4,vLo.y);';
function materials(T) {
  const leaf = new THREE.MeshStandardMaterial({ map: T, alphaTest: .36, side: THREE.DoubleSide, roughness: .82, vertexColors: true }); leaf.alphaToCoverage = true; leaf.envMapIntensity = 1;
  leaf.onBeforeCompile = s => { swayV(s); s.uniforms.uLamp = shared.uLamp; s.uniforms.uNight = shared.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSd;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n vSd=fract(sin(dot(instanceMatrix[3].xz,vec2(12.98,78.2)))*437.5);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLo; varying float vSd; uniform sampler2D uLamp; uniform float uNight;').replace('#include <map_fragment>', `#include <map_fragment>
 ${FADE('1.4', '3.2')}
 { vec2 px=vMapUv*vec2(${CW * COLS}.,${CW * ROWS}.); vec2 a=dFdx(px),b=dFdy(px); float m=max(0.,.5*log2(max(dot(a,a),dot(b,b)))); diffuseColor.a*=1.+m*.16; diffuseColor.rgb*=mix(vec3(.80,.92,.78),vec3(1.0,1.06,.86),vSd); } // crowns stay full in the distance`)
      .replace('#include <normal_fragment_maps>', ' normal=normalize(vNormal); nonPerturbedNormal=normal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + LAMPS)
      .replace('#include <opaque_fragment>', `{ float warm=step(diffuseColor.g,max(diffuseColor.r,diffuseColor.b)*.98); outgoingLight+=diffuseColor.rgb*mix(vec3(.80,1.15,.28),vec3(1.),warm)*reflectedLight.directDiffuse/max(diffuseColor.rgb,vec3(.02))*.10*vColor.r;
#if NUM_DIR_LIGHTS > 0
 float bk=pow(max(0.,dot(-normalize(vViewPosition),directionalLights[0].direction)),4.); outgoingLight+=diffuseColor.rgb*mix(vec3(.75,1.15,.22),vec3(1.),warm)*directionalLights[0].color*bk*.06*smoothstep(.45,1.,vColor.r);
#endif
 }\n#include <opaque_fragment>`); }; leaf.customProgramCacheKey = () => 'tlv-leaf';
  const trunk = new THREE.MeshStandardMaterial({ roughness: .94, vertexColors: true }); trunk.onBeforeCompile = s => { s.uniforms.uNoise = shared.uNoise; s.uniforms.uLamp = shared.uLamp; s.uniforms.uNight = shared.uNight; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vBk; varying vec3 vLo;').replace('#include <project_vertex>', '#include <project_vertex>\n vBk=uv;\n#ifdef USE_INSTANCING\n vLo=(instanceMatrix*vec4(position,1.)).xyz;\n#else\n vLo=position;\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vBk; varying vec3 vLo; uniform sampler2D uNoise; uniform sampler2D uLamp; uniform float uNight; float bkH;').replace('#include <color_fragment>', `#include <color_fragment>
 ${FADE('.8', '2.')}
 { vec4 a=texture2D(uNoise,vBk*vec2(2.,.37)),b=texture2D(uNoise,vBk*vec2(5.,1.6)+.37),c=texture2D(uNoise,vBk*vec2(2.,6.)+.71); bkH=a.b*.45+b.r*.35+c.g*.12+a.r*.3; float f=smoothstep(.30,.78,bkH); diffuseColor.rgb*=mix(.42,1.02,f)*mix(vec3(1.04,.98,.90),vec3(.95,1.,1.02),a.a); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.72,.86,.55),smoothstep(.58,.75,b.a)*.35); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 { vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition); vec3 r1=cross(sy,normal),r2=cross(normal,sx); float de=dot(sx,r1); vec2 h=vec2(dFdx(bkH),dFdy(bkH))*.030*smoothstep(26.,5.,length(vViewPosition)); vec3 g=sign(de)*(h.x*r1+h.y*r2); normal=normalize(abs(de)*normal-g); }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + LAMPS); }; trunk.customProgramCacheKey = () => 'tlv-bark';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: T, alphaTest: .4, side: THREE.DoubleSide }); depth.onBeforeCompile = s => { swayV(s); s.uniforms.uNoise = shared.uNoise; s.uniforms.uSR = shared.uSR; s.uniforms.uSU = shared.uSU; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLo; uniform sampler2D uNoise; uniform vec3 uSR,uSU;').replace('#include <map_fragment>', '#include <map_fragment>\n { vec2 q=vec2(dot(vLo,uSR),dot(vLo,uSU)); if(texture2D(uNoise,q*.043).r*.5+texture2D(uNoise,q*.17+.4).r*.5>.525) discard; } // real crowns let sun flecks through'); }; depth.customProgramCacheKey = () => 'tlv-depth';
  return { leaf, trunk, depth };
}

/* ---------- planting: every street has its own tree, as in the real city ---------- */
const STREET = ['ficus', 'tipuana', 'ficus', 'poinciana', 'ficus', 'jacaranda', 'ficus', 'sycamore'];
function species(t) {
  if (Math.hypot(t.x - SQ.x, t.z - SQ.z) < 40) return t.c < .5 ? 'ficus' : t.c < .8 ? 'poinciana' : 'jacaranda';
  if (Math.abs(t.z - 255) < 9) return t.c < .88 ? 'ficus' : 'poinciana'; // Rothschild
  let s = null; VX.forEach((v, i) => { if (Math.abs(t.x - v.x) < v.w / 2 + 5) s = v.main ? 'ficus' : STREET[(i * 3 + 1) % 8]; }); if (!s) HZ.forEach((h, i) => { if (Math.abs(t.z - h.z) < h.w / 2 + 5) s = h.main ? 'ficus' : STREET[(i * 5 + 3) % 8]; });
  if (s) return t.c < .84 ? s : t.c < .93 ? 'ficus' : 'tipuana'; const c = t.c; return c < .34 ? 'sycamore' : c < .62 ? 'ficus' : c < .76 ? 'tipuana' : c < .89 ? 'poinciana' : 'jacaranda';
}
export let leafArt = null;
export function forest(scene, trees, palms, datePalms) {
  const T = leafArt = atlas(), M = materials(T), by = {}, pools = []; for (const t of trees) { t.kind = species(t); let k = t.kind; if (k == 'ficus' && t.c * 97 % 1 < .5) k = 'ficus2'; (by[k] ||= []).push(t); }
  let seed = 40; for (const k in SP) { seed += 7; if (!by[k]) continue; const sp = SP[k], G = grow(sp, seed), lv = (n, s, w) => [{ geo: leaves(G, n, s), mat: M.leaf, depth: M.depth }, { geo: w, mat: M.trunk }];
    pools.push(new Pool(scene, by[k], [{ max: 34, cap: 200, parts: lv(sp.n, sp.s, wood(G, .016, 12, 1, true)) }, { max: 120, parts: lv(sp.n * .25 | 0, sp.s * 1.62, wood(G, .05, 6, 2, false)) }, { max: 900, parts: lv(sp.n * .075 | 0, sp.s * 2.6, wood(G, .11, 4, 3, false)) }], { shadowLv: 1, farShadowLv: 1 })); }
  const fan = [], date = []; for (const p of palms) (p.x < -450 && p.x > -455 || p.x > -430 && Math.sin(p.x * 7.1 + p.z * 3.3) > .35 ? date : fan).push(p); const w = [0, 1, 2].map(washingtonia); pools.push(new Pool(scene, fan, [70, 230, 1100].map((max, i) => ({ max, cap: i ? undefined : 200, parts: [{ geo: w[i].leaf, mat: M.leaf, depth: M.depth }, { geo: w[i].wood, mat: M.trunk }] })), { shadowLv: 1, farShadowLv: 1 }));
  if (date.length) pools.push(datePalms(date)); return pools;
}
