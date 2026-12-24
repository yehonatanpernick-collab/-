// Tel Aviv building kit. Every building is coded in local space: street facade on +z, origin at the centre of the footprint.
// b = base geometry (always drawn), d = detail geometry (drawn near the player only)
import { S } from './build.js';
export function rng(seed) { let s = seed | 0 || 1; const f = () => { s = Math.imul(s ^ s >>> 15, 1 | s); s = s + Math.imul(s ^ s >>> 7, 61 | s) ^ s; return ((s ^ s >>> 14) >>> 0) / 4294967296; }; let st = seed >>> 0; const r = () => { st = st + 0x6D2B79F5 | 0; let t = Math.imul(st ^ st >>> 15, 1 | st); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; r.pick = a => a[r() * a.length | 0]; r.r = (a, b) => a + (b - a) * r(); r.ch = p => r() < p; return r; }
const WHITES = [0xf1ece0, 0xeee6d6, 0xf4f1ea, 0xe6ddca, 0xe9e2d3, 0xf0e9da, 0xdcd3c1, 0xe8e4da, 0xd9cdb6, 0xefe4c9, 0xd6cfc2, 0xf3eee4], PASTEL = [0xe9c9a4, 0xe6b8a0, 0xc9d3c0, 0xe8d59a, 0xb9cdd3, 0xe2a88c, 0xd8c3cf, 0xf0dcb4, 0xc98f6f, 0xdfd0b0];
// interiors that match the sign: 0 cafe, 1 bakery, 2 grocery, 3 clothes, 4 books, 5 bar, 6 grill, 7 cabinets
const INSIDE = [6, 0, 0, 1, 6, 2, 5, 0, 0, 6, 1, 6, 7, 4, 7, 2, 2, 7, 4, 5, 3, 7, 2, 7, 2, 2, 7, 3, 5, 5, 3, 2];
const shopw = (w, h, r, k) => ((r() * 32 | 0) * 8 + INSIDE[k % 32]) << 16 | Math.min(255, w * 25.5) << 8 | Math.min(255, h * 25.5);
const hexw = (w, h, r) => (r() * 255 | 0) << 16 | Math.min(255, w * 25.5) << 8 | Math.min(255, h * 25.5);
// facade frame: origin (x,z) of its left end seen from outside, u along, n outward
const faces = (w, d) => [{ x: -w / 2, z: d / 2, ux: 1, uz: 0, nx: 0, nz: 1, L: w }, { x: w / 2, z: d / 2, ux: 0, uz: -1, nx: 1, nz: 0, L: d }, { x: w / 2, z: -d / 2, ux: -1, uz: 0, nx: 0, nz: -1, L: w }, { x: -w / 2, z: -d / 2, ux: 0, uz: 1, nx: -1, nz: 0, L: d }];
const P = (f, u, y, o) => [f.x + f.ux * u + f.nx * o, y, f.z + f.uz * u + f.nz * o];
const fq = (b, f, u0, u1, y0, y1, o, c, m, uv) => b.quad(P(f, u0, y0, o), P(f, u1, y0, o), P(f, u1, y1, o), P(f, u0, y1, o), c, m, uv);
function fb(b, f, u0, u1, y0, y1, o0, o1, c, m) { fq(b, f, u0, u1, y0, y1, o1, c, m); b.quad(P(f, u1, y0, o1), P(f, u1, y0, o0), P(f, u1, y1, o0), P(f, u1, y1, o1), c, m); b.quad(P(f, u0, y0, o0), P(f, u0, y0, o1), P(f, u0, y1, o1), P(f, u0, y1, o0), c, m); b.quad(P(f, u0, y1, o1), P(f, u1, y1, o1), P(f, u1, y1, o0), P(f, u0, y1, o0), c, m); b.quad(P(f, u0, y0, o0), P(f, u1, y0, o0), P(f, u1, y0, o1), P(f, u0, y0, o1), c, m); }
function win(b, d, f, u, y, w, h, r, { ring = 0xe9e6de, sill = true, o = .02, fancy = true, shut = 0, dice = true } = {}) {
  fq(b, f, u - w / 2, u + w / 2, y, y + h, o, hexw(w, h, r), S.window, [0, 0, 1, 1]);
  if (!fancy) return; const k = .07, a = u - w / 2, e = u + w / 2, q = o + .11;
  const R = (x0, x1, y0, y1, X0, X1, Y0, Y1) => 0;
  const pr = [[a, y], [e, y], [e, y + h], [a, y + h]], ou = [[a - k, y - k], [e + k, y - k], [e + k, y + h + k], [a - k, y + h + k]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; d.quad(P(f, ...ou[i], q), P(f, ...ou[j], q), P(f, ...pr[j], q), P(f, ...pr[i], q), ring, S.paint); d.quad(P(f, ...pr[i], q), P(f, ...pr[j], q), P(f, ...pr[j], o), P(f, ...pr[i], o), ring, S.paint); d.quad(P(f, ...ou[j], q), P(f, ...ou[i], q), P(f, ...ou[i], 0), P(f, ...ou[j], 0), ring, S.paint); }
  if (sill) fb(d, f, a - .12, e + .12, y - .16, y - .07, 0, .24, 0xd8d2c4, S.paint);
  if (shut) { const g = y + h * (1 - shut); fq(b, f, a + .02, e - .02, g, y + h, o + .06, dice ? r.pick([0xe8e2d2, 0xd9d4c8, 0xcfc4ab, 0xf0ede4]) : 0xdcd6c8, S.shutter); }
}
function ac(d, f, u, y, r) { const c = r.pick([0xdedbd2, 0xcfcabd, 0xe8e6e0]); fb(d, f, u - .42, u + .42, y, y + .58, .08, .42, c, S.paint); const p = P(f, u + .08, y + .29, .43); /* fan */ fq(d, f, u - .32, u + .18, y + .06, y + .52, .43, 0x3a3a38, S.shutter); fb(d, f, u - .36, u - .30, y - .14, y, 0, .4, 0x77736a, S.metal); fb(d, f, u + .30, u + .36, y - .14, y, 0, .4, 0x77736a, S.metal); if (r.ch(.6)) fb(d, f, u + .44, u + .50, Math.max(3, y - r.r(1, 5)), y + .2, 0, .06, 0xd8d5cb, S.paint); }
function rail(d, f, u0, u1, y, o, c = 0x4a4a48) { fb(d, f, u0, u1, y + .95, y + 1.0, o - .05, o, c, S.metal); fb(d, f, u0, u1, y + .1, y + .14, o - .04, o, c, S.metal); const n = Math.max(2, Math.round((u1 - u0) / .28)); for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; fq(d, f, u - .012, u + .012, y + .1, y + .97, o - .02, c, S.metal); } }
function laundry(d, f, u0, u1, y, o, r) { fb(d, f, u0, u1, y + .9, y + .92, o + .3, o + .32, 0xdddddd, S.paint); let u = u0 + .1; while (u < u1 - .5) { const w = r.r(.35, .7), h = r.r(.45, .85); fq(d, f, u, u + w, y + .9 - h, y + .9, o + .32, r.pick([0xf2f2ee, 0x3b6ea5, 0xc94f4f, 0xe8c04a, 0x2f2f35, 0x7fa38a, 0xe79ab0]), S.rubber); u += w + r.r(.05, .3); } }

export function dude(b, d, x, y, z, rot, r) { // solar water heater: white tank on a frame + dark collectors. rot turns it so collectors face south
  const ox = b.ox, oy = b.oy, oz = b.oz, cr = b.cr, sr = b.sr; const wx = ox + x * cr + z * sr, wz = oz - x * sr + z * cr;
  for (const q of [b, d]) q.at(wx, oy + y, wz, rot);
  const tk = r.pick([0xf2f1ec, 0xe4e1d8, 0xd7d9da, 0xf6f5f2]), n = r.ch(.45) ? 2 : 1;
  b.tube(0, 1.42, -.55, .31, 1.45, tk, S.paint, 12); for (let i = 0; i < n; i++) { const X = n > 1 ? (i - .5) * 1.04 : 0; b.quad([X - .49, .22, 1.0], [X + .49, .22, 1.0], [X + .49, 1.12, -.36], [X - .49, 1.12, -.36], 0, S.solar); d.quad([X + .49, .14, .98], [X - .49, .14, .98], [X - .49, 1.04, -.38], [X + .49, 1.04, -.38], 0x9a9a96, S.metal); d.box(X - .5, .16, 1.0, .05, .1, .05, 0xb9bab8, S.metal, 63); }
  for (const s of [-.6, .6]) { d.box(s, 0, -.55, .05, 1.15, .05, 0x8d8f8e, S.metal, 15); d.box(s, 0, .92, .05, .2, .05, 0x8d8f8e, S.metal, 15); } d.box(.78, .02, -.3, .04, 1.3, .04, 0x8a4b32, S.metal, 15);
  for (const q of [b, d]) { q.ox = ox; q.oy = oy; q.oz = oz; q.cr = cr; q.sr = sr; }
}
// a clump of arching leaves, each one tapered and bent; flowers on some of the tips
function tuft(d, x, y, z, n, len, r, { sx = .02, sz = .02, cols = [0x3f6a30, 0x4d7a35, 0x5f8a3c, 0x6f9a48], fl = 0, w = .045, up = .8 } = {}) {
  for (let i = 0; i < n; i++) { const a = r() * 6.28, L = len * r.r(.6, 1), cx = Math.cos(a), cz = Math.sin(a), X = x + r.r(-sx, sx), Z = z + r.r(-sz, sz), c = r.pick(cols), lean = r.r(.25, 1), W = w * r.r(.7, 1.3); let p = null;
    for (let k = 0; k <= 4; k++) { const t = k / 4, o = lean * L * t * t * .8 + L * t * .12, h = y + L * up * (t * 1.25 - t * t * lean * .62), q = W * Math.sin(Math.PI * Math.min(1, t * .8 + .2)), A = [X + cx * o - cz * q, h, Z + cz * o + cx * q], B = [X + cx * o + cz * q, h, Z + cz * o - cx * q]; if (p) { d.quad(p[0], p[1], B, A, c, S.rubber); d.quad(p[1], p[0], A, B, c, S.rubber); } p = [A, B]; if (k == 4 && fl && r.ch(.5)) d.cyl(X + cx * o, h - .02, Z + cz * o, .012, .045, fl, S.rubber, 6, .045); } }
}
function palmPot(d, x, y, z, r) { d.cyl(x, y, z, .24, .45, r.pick([0xb5653c, 0xe8e4dc, 0x3b3d40]), S.rubber, 14, .31); d.cyl(x, y + .40, z, .33, .06, 0xb0a898, S.rubber, 14, .33); for (let i = 0; i < 9; i++) { r(); r(); } tuft(d, x, y + .44, z, 16, 1.0, rng(x * 91 + z * 37 + y * 13 | 0), { w: .06 }); }

export function roof(b, d, w, dp, y, col, r, rot, { tanks = true, n = 4, keep = true } = {}) {
  // parapet ring, stair hut, solar heaters, water tanks, AC, antennas, terrace life
  const f = faces(w, dp), H = r.r(.75, 1.15); for (const q of f) { fq(b, q, 0, q.L, y, y + H, 0, col, S.plaster); const i = { ...q }; b.quad(P(q, q.L - .22, y, -.22), P(q, .22, y, -.22), P(q, .22, y + H, -.22), P(q, q.L - .22, y + H, -.22), col, S.plaster); b.quad(P(q, 0, y + H, 0), P(q, q.L, y + H, 0), P(q, q.L - .22, y + H, -.22), P(q, .22, y + H, -.22), 0xd9d4c8, S.paint); }
  b.quad([-w / 2, y + .02, dp / 2], [w / 2, y + .02, dp / 2], [w / 2, y + .02, -dp / 2], [-w / 2, y + .02, -dp / 2], r.pick([0xe9e7e0, 0xdcdad2, 0xc9c5bb, 0xb8b2a6, 0xefeeea]), S.roof);
  const hx = r.r(-.18, .18) * w, hz = -dp * r.r(.18, .3); b.box(hx, y, hz, 3.2, 2.7, 4.2, col, S.plaster, 15); b.box(hx, y + 2.7, hz, 3.7, .18, 4.7, 0xdeded8, S.paint, 63, 0xd6d4cc, S.roof); d.box(hx + .3, y, hz + 2.12, .95, 2.05, .06, 0x6f7f86, S.paint, 29);
  const spots = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { const x = -w / 2 + 1.6 + i * (w - 3.2) / 4, z = -dp / 2 + 1.7 + j * (dp - 3.4) / 3; if (Math.abs(x - hx) < 2.9 && Math.abs(z - hz) < 3.4) continue; if (keep && Math.hypot(x, z - dp * .22) < 3.3) continue; spots.push([x, z]); }
  spots.sort(() => r() - .5); let k = 0;
  if (tanks) for (let i = 0; i < n && k < spots.length; i++) { const [x, z] = spots[k++]; dude(b, d, x, y, z, rot, r); }
  const more = r() * 4 | 0; for (let i = 0; i < more && k < spots.length; i++) { const [x, z] = spots[k++], t = r(); if (t < .3) { d.cyl(x, y + .25, z, .55, 1.2, r.pick([0x1d1e20, 0xe8e8e4, 0x3c5a86]), S.paint, 12); } else if (t < .6) { d.box(x, y + .12, z, .95, .72, .4, 0xdcd9d0, S.paint); d.box(x, y + .18, z + .21, .55, .55, .02, 0x34342f, S.shutter, 1); } else if (t < .8) { palmPot(d, x, y, z, r); palmPot(d, x + .9, y, z + .2, r); } else { d.box(x, y, z, 1.8, .42, .65, 0xe7e4dc, S.rubber); d.box(x, y + .42, z - .28, 1.8, .4, .12, 0xd9d6cc, S.rubber); } }
  if (r.ch(.5)) { const x = hx + r.r(-1, 1), z = hz; d.box(x, y + 2.8, z, .05, 2.6, .05, 0x8e8e8b, S.metal, 15); for (let i = 0; i < 4; i++) d.box(x, y + 4.2 + i * .3, z, 1.1 - i * .2, .025, .025, 0xa5a5a2, S.metal, 63); }
  if (r.ch(.35)) { d.cyl(hx + 1.2, y + 2.85, hz + 1, .05, .5, 0x9a9a96, S.metal, 5); d.cyl(hx + 1.2, y + 3.2, hz + 1.1, .08, .18, 0xe6e6e2, S.paint, 12, .42, false); }
  return [hx, hz];
}

function storefront(b, d, f, y0, h, r, sign, u0 = 0, u1 = f.L) {
  const n = Math.max(1, Math.round((u1 - u0) / 5)), w = (u1 - u0) / n; const spots = [];
  for (let i = 0; i < n; i++) {
    const a = u0 + i * w, e = a + w, k = sign(); fq(b, f, a + .2, e - .2, y0, y0 + h - .95, .02, shopw(w - .4, h - .95, r, k), S.shop); fb(b, f, a - .1, a + .2, y0, y0 + h, 0, .14, r.pick([0x3b3f42, 0x7a6a58, 0xd8d2c4, 0x2c4a45]), S.paint);
    const cu = (a + e) / 2, sw = Math.min(w - .5, 4.4); fb(b, f, cu - sw / 2 - .08, cu + sw / 2 + .08, y0 + h - 1.12, y0 + h - .02, .02, .20, 0x22252a, S.paint); const V = 1 - (Math.floor(k / 4) + 1) / 16, U = (k % 4) / 4; fq(b, f, cu - sw / 2, cu + sw / 2, y0 + h - 1.08, y0 + h - .06, .21, 0xffffff, S.sign, [U + .001, V + .001, U + .249, V + .0615]);
    // the shop front as an object: plinth, posts, glazing bars, a door handle, the sign's lamps
    { const r = own(b, f.x * 31 + f.z * 57 + i * 101), F = r.pick([0x1f2224, 0x2b2623, 0x8f9496, 0x23352f]), T = y0 + h - 1.14, D = a + .2 + (w - .4) * .70, m = w > 2.4; fb(d, f, a + .2, e - .2, y0 - .02, y0 + .2, .02, .11, F, S.paint); fb(d, f, a + .2, e - .2, T - .06, T + .02, .02, .12, F, S.paint); for (const x of [a + .23, e - .23]) fb(d, f, x - .035, x + .035, y0, T, .02, .10, F, S.paint); if (m) { for (const x of [D, D + 1.0]) if (x < e - .3) fb(d, f, x - .03, x + .03, y0 + .2, T, .02, .085, F, S.paint); fb(d, f, D, Math.min(e - .25, D + 1), y0 + 2.12, y0 + 2.18, .02, .085, F, S.paint); fb(d, f, D + .1, D + .13, y0 + .85, y0 + 1.35, .10, .13, 0xc9ccca, S.metal); }
      const sl = Math.min(w - .5, 4.4), ns = Math.max(2, Math.round(sl / 1.3)); if (r.ch(.55)) for (let k = 0; k < ns; k++) { const x = (a + e) / 2 - sl / 2 + (k + .5) * sl / ns; fb(d, f, x - .012, x + .012, y0 + h + .05, y0 + h + .075, .05, .52, 0x1c1d1e, S.metal); fb(d, f, x - .07, x + .07, y0 + h - .03, y0 + h + .06, .46, .60, 0x1c1d1e, S.paint); fb(d, f, x - .05, x + .05, y0 + h - .045, y0 + h - .03, .48, .58, 0xffdca8, S.lamp); } }
    if (r.ch(.62)) { const c = r.pick([0xb5342b, 0x1f5e4a, 0x274b7a, 0xd08a2a, 0x6d2f45, 0x2e2e30, 0xc24e2e]), o = r.r(1.3, 2.1), yt = y0 + h - 1.15, yb = yt - .62; b.quad(P(f, a + .25, yb, o), P(f, e - .25, yb, o), P(f, e - .25, yt, .1), P(f, a + .25, yt, .1), c, S.awning); b.quad(P(f, e - .25, yb, o), P(f, a + .25, yb, o), P(f, a + .25, yt, .1), P(f, e - .25, yt, .1), c, S.awning); fq(b, f, a + .25, e - .25, yb - .24, yb, o, c, S.awning); }
    if (r.ch(.5)) for (let t = 0; t < 2; t++) { const p = P(f, cu + (t - .5) * 1.9, y0, r.r(1.4, 2.4)); d.mark('table', p[0], y0, p[2]); for (const s of [-.62, .62]) d.mark('seat', p[0] + s, y0, p[2], -Math.sign(s) * Math.PI / 2); d.cyl(p[0], y0, p[2], .03, .72, 0x55565a, S.metal, 5); d.cyl(p[0], y0 + .72, p[2], .36, .04, r.pick([0xe9e6dd, 0x8a5a34, 0x3a6f6a]), S.paint, 12); d.cyl(p[0], y0, p[2], .2, .025, 0x55565a, S.metal, 12, .16); const wc = r.pick([0xa9743f, 0x3a2a1c, 0xc8b89a, 0x2f4f46]); for (const s of [-1, 1]) { const X = p[0] + s * .62; d.box(X, y0 + .43, p[2], .40, .03, .40, wc, S.wood, 63); for (const a of [-.17, .17]) { d.box(X - s * .17, y0, p[2] + a, .025, .43, .025, 0x2b2c2e, S.metal, 15); d.box(X + s * .18, y0, p[2] + a, .025, .86, .025, 0x2b2c2e, S.metal, 63); } for (const h of [.56, .67, .78]) d.box(X + s * .185, y0 + h, p[2], .018, .06, .38, wc, S.wood, 63); }
      { const X = p[0], Z = p[2]; d.cyl(X + .12, y0 + .76, Z + .08, .035, .09, 0xf4f2ec, S.paint, 10, .042); d.cyl(X - .14, y0 + .76, Z - .06, .035, .12, r.pick([0xe7a13a, 0xc94a35, 0x7fb06a, 0x5a3a22]), S.paint, 10, .03); d.box(X - .02, y0 + .76, Z + .17, .12, .012, .16, 0xf6f4ee, S.paint, 63); } }
    spots.push(P(f, cu, y0, 2.6));
  }
  return spots;
}

/* everything that collects on a Tel Aviv facade: painted base, slab lines, rain pipes, cables, gas bottles, meters, back doors, barred windows */
const own = (b, k = 0) => rng((b.ox * 131 + b.oz * 17 + k) * 7 | 0); // its own dice, so that adding details never reshuffles the city
export function dress(b, d, f, w, dp, g, fl, fh, col, shop, open) { const r = own(b), lo = open ? g : .2;
  const H = g + fl * fh, base = r.pick([0x8f887a, 0xa39a88, 0x7d7b74, 0xb5a78f]);
  for (const s of [1, 2, 3]) { const q = f[s], L = q.L; if (!open && (s != 2 || !shop)) fb(b, q, 0, L, 0, .62, 0, .035, base, S.plaster); for (let i = 0; i <= fl; i++) if (s != 2) fb(d, q, .05, L - .05, g + i * fh - .05, g + i * fh + .02, 0, .028, col, S.plaster);
    const u = r.ch(.5) ? .32 : L - .32; pipe(d, q, u, lo, H + .3, r.pick([0xd8d3c6, 0xa9a598, 0xc9bfa8])); if (r.ch(.6)) pipe(d, q, u + (u < 1 ? .2 : -.2), lo, H - r.r(1, 5), 0xd9d5ca, .035);
    for (let k = 0; k < 2; k++) { let a = r.r(.8, L - .8), y = r.r(g + .4, H - .5); for (let n = 0; n < 4; n++) { const e = Math.min(L - .3, Math.max(.3, a + r.r(-3.4, 3.4))), z = Math.max(g, y - r.r(.8, 3.6)); fb(d, q, Math.min(a, e), Math.max(a, e), y, y + .018, 0, .02, 0x26272a, S.rubber); fb(d, q, e - .009, e + .009, z, y, 0, .02, 0x26272a, S.rubber); a = e; y = z; } }
    if (s == 2 || open) continue; const n = Math.max(2, Math.round(L / 3.4)), door = r() * n | 0;
    for (let j = 0; j < n; j++) { const c = (j + .5) * L / n; if (j == door) { fb(d, q, c - .55, c + .55, 0, 2.2, 0, .05, 0x8d8a82, S.paint); fb(d, q, c - .47, c + .47, .04, 2.12, .02, .07, r.pick([0x4a5f58, 0x6f4f3a, 0x55606a, 0x7a3b30]), S.paint); fb(d, q, c + .32, c + .37, 1.0, 1.16, .07, .13, 0xc9cccc, S.metal); for (let k = 0; k < 5; k++) fb(d, q, c - .3, c + .3, 1.6 + k * .07, 1.63 + k * .07, .07, .085, 0x22282a, S.paint); fb(d, q, c - .75, c + .75, 2.36, 2.42, 0, .62, 0xd6d0c2, S.plaster); fb(d, q, c - .06, c + .06, 2.22, 2.34, 0, .12, 0xffe2b0, S.lamp); }
      else if (r.ch(.62)) { win(b, d, q, c, 1.25, 1.25, 1.15, r, { o: .04 }); for (let k = 0; k < 9; k++) fb(d, q, c - .62 + k * .155 - .009, c - .62 + k * .155 + .009, 1.2, 2.45, .19, .208, 0x3a3c3d, S.metal); for (const y of [1.3, 1.82, 2.34]) fb(d, q, c - .66, c + .66, y, y + .022, .185, .213, 0x3a3c3d, S.metal); }
      else if (r.ch(.6)) { const h = r.r(.9, 1.3); fb(d, q, c - .8, c + .8, .75, .75 + h, 0, .24, 0xb9b6aa, S.paint); for (let k = 0; k < 4; k++) { const x = c - .78 + k * .395; fb(d, q, x, x + .37, .79, .71 + h, .24, .252, 0xc8c5b9, S.paint); fb(d, q, x + .1, x + .27, .71 + h - .32, .71 + h - .12, .252, .262, 0x1d2528, S.glass); } }
      else for (let k = 0; k < 2; k++) { const p = P(q, c - .3 + k * .5, 0, .30); d.cyl(p[0], .02, p[2], .19, 1.12, r.pick([0x8c9396, 0x77808a]), S.paint, 12); d.cyl(p[0], 1.14, p[2], .19, .13, 0x8c9396, S.paint, 12, .07); d.cyl(p[0], 1.27, p[2], .06, .12, 0x55585a, S.metal, 8); } } }
}
function pipe(d, f, u, y0, y1, c, w = .055) { const p = P(f, u, y0, .10); d.cyl(p[0], y0, p[2], w, y1 - y0, c, S.paint, 8, w, false); for (let y = y0 + 1; y < y1; y += 2.4) fb(d, f, u - w - .02, u + w + .02, y, y + .05, 0, .10 + w + .012, 0x8f8c84, S.metal); }

/* ---- 1930s International Style: ribbon balconies with rounded corners, strip windows, thermometer stairwell ---- */
export function bauhaus(b, d, w, dp, fl, r, o) {
  const g = o.shop ? 3.9 : 3.0, fh = 3.15, H = g + fl * fh, col = o.col ?? r.pick(WHITES), f = faces(w, dp), side = r.ch(.5) ? 1 : -1; let spots = [];
  if (o.shop) { b.box(0, 0, 0, w, g, dp, col, S.plaster, 15); spots = storefront(b, d, f[0], .15, g - .15, r, o.sign); }
  else if (o.pil) { b.box(0, 0, -dp * .12, w * .62, g, dp * .62, r.pick([0xb9b2a2, 0xcfc7b4, 0x9d978a]), S.plaster, 15); for (const x of [-w / 2 + .5, -w / 6, w / 6, w / 2 - .5]) for (const z of [dp / 2 - .5, 0, -dp / 2 + .5]) b.box(x, 0, z, .45, g, .45, col, S.plaster, 15); b.quad([-w / 2, g, -dp / 2], [w / 2, g, -dp / 2], [w / 2, g, dp / 2], [-w / 2, g, dp / 2], 0xbdb7aa, S.plaster); }
  else { b.box(0, 0, 0, w, g, dp, col, S.plaster, 15); for (let i = 0; i < 3; i++) win(b, d, f[0], w * (.2 + i * .3), 1.0, 1.5, 1.4, r); }
  b.box(0, g, 0, w, fl * fh, dp, col, S.plaster, 15);
  const st = side > 0 ? 1.7 : w - 1.7; // stairwell axis
  fb(b, f[0], st - 1.15, st + 1.15, o.shop ? g : 0, H + 1.6, 0, .35, col, S.plaster); for (let i = 0; i < fl * 2 + 1; i++) win(b, d, f[0], st, g + .55 + i * fh / 2, 1.1, .85, r, { o: .37, sill: false, fancy: i % 2 == 0 });
  const bu0 = side > 0 ? 3.4 : -.0, bu1 = side > 0 ? w : w - 3.4, D = r.r(1.25, 1.75), curved = r.ch(.72), rail_ = !curved && r.ch(.5), RR = Math.min(D, 1.35), wrap = curved && r.ch(.6) ? dp * r.r(.22, .4) : 0; const X0 = -w / 2 + bu0, X1 = -w / 2 + bu1, Z = dp / 2;
  const path = (off) => { const p = [], out = []; const rr = RR; const arc = (cx, cz, a0, a1) => { for (let i = 0; i <= 6; i++) { const a = a0 + (a1 - a0) * i / 6; out.push([cx + Math.cos(a) * rr, cz + Math.sin(a) * rr]); } };
    if (side < 0) { if (wrap) { out.push([X0 - D, Z - wrap], [X0 - D, Z + D - rr]); arc(X0 - D + rr, Z + D - rr, Math.PI, Math.PI / 2); } else { out.push([X0, Z]); if (curved) arc(X0 + rr, Z + D - rr, Math.PI, Math.PI / 2); else out.push([X0, Z + D]); } out.push([X1, Z + D], [X1, Z]); }
    else { out.push([X0, Z], [X0, Z + D]); if (wrap) { arc(X1 + D - rr, Z + D - rr, Math.PI / 2, 0); out.push([X1 + D, Z - wrap]); } else { if (curved) arc(X1 - rr, Z + D - rr, Math.PI / 2, 0); else out.push([X1, Z + D]); out.push([X1, Z]); } } return out; };
  const pth = path(), slab = wrap ? (side < 0 ? [...pth, [X0, Z], [X0, Z - wrap]] : [...pth, [X1, Z - wrap], [X1, Z]]) : pth;
  const fan = (y, up) => { if (!wrap) { b.poly(slab, y, up ? 0xc9c2b2 : col, S.plaster, up); return; } // split L shape: front strip + side strip
    const s = side < 0 ? -1 : 1, xa = side < 0 ? X0 - D : X1, xb = side < 0 ? X0 : X1 + D; const front = pth.slice(side < 0 ? 1 : 0, side < 0 ? undefined : pth.length - 1); if (side < 0) front.push([X0 - D, Z]); else front.push([X1 + D, Z]); b.poly(front, y, up ? 0xc9c2b2 : col, S.plaster, up); const q = [[xa, y, Z], [xb, y, Z], [xb, y, Z - wrap], [xa, y, Z - wrap]]; if (!up) q.reverse(); b.quad(...q, up ? 0xc9c2b2 : col, S.plaster); };
  const closed = o.closed ?? r();
  for (let i = 0; i < fl; i++) {
    const y = g + i * fh; fan(y + .0, true); fan(y - .16, false); b.wall(pth, y - .16, rail_ ? .24 : 1.12, col, S.plaster, { th: rail_ ? 0 : .13 });
    if (rail_) { rail(d, f[0], bu0, bu1, y, D); } else { d.wall(pth, y + 1.02, .05, 0xb8b4aa, S.metal, { th: .05 }); }
    const L = bu1 - bu0, k = Math.max(2, Math.round(L / 3.6)); for (let j = 0; j < k; j++) { const u = bu0 + (j + .5) * L / k, big = r.ch(.6); win(b, d, f[0], u, y + (big ? .05 : .95), big ? 2.2 : 1.7, big ? 2.25 : 1.35, r, { sill: !big, shut: r.ch(.35) ? r.r(.25, .9) : 0 }); if (r.ch(.16) && closed < .5) { fq(b, f[0], u - L / k / 2 + .05, u + L / k / 2 - .05, y + 1.0, y + fh - .2, D - .1, r.pick([0xe8e2d2, 0xd3ccba, 0xf0ede4]), S.shutter); } if (r.ch(.22)) palmPot(d, -w / 2 + u + .9, y, Z + D - .5, r); }
    if (i == fl - 1) { fan(y + fh - .02, true); fan(y + fh - .18, false); b.wall(pth, y + fh - .18, .18, col, S.plaster); }
    sideback(b, d, f, y, fh, r, col, wrap, side, D);
  }
  dress(b, d, f, w, dp, g, fl, fh, col, o.shop, !o.shop && o.pil); if (!o.shop && o.pil) lobby(d, f[0], w, dp, g); const hut = roof(b, d, w, dp, H, col, r, o.rot, { n: 2 + (fl * .8 | 0) }); return { H, spots, hut };
}
// under a building on pillars: glazed lobby door, letter boxes, a hedge, the house lamp
function lobby(d, f, w, dp, g) { const c = w * .5, z = -dp / 2 + dp * .38 + dp * .31; const q = { ...f, z }; fq(d, q, c - 1.1, c + 1.1, .05, 2.4, .03, 0x101416, S.glass); for (const x of [-1.1, 0, 1.1]) fb(d, q, c + x - .04, c + x + .04, 0, 2.44, .02, .09, 0x6b4a30, S.wood); fb(d, q, c - 1.14, c + 1.14, 2.38, 2.48, .02, .10, 0x6b4a30, S.wood); fb(d, q, c + 1.5, c + 2.5, 1.0, 1.7, .01, .16, 0x8f9496, S.metal); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) fb(d, q, c + 1.53 + i * .245, c + 1.75 + i * .245, 1.03 + j * .22, 1.23 + j * .22, .16, .17, 0xb9bdbd, S.metal); fb(d, q, c - .3, c + .3, g - .1, g - .02, .5, 1.1, 0xffe2b0, S.lamp); }
function sideback(b, d, f, y, fh, r, col, wrap = 0, side = 0) {
  for (const s of [1, 3]) { const q = f[s], n = Math.max(2, Math.round(q.L / 4.6)); for (let j = 0; j < n; j++) { const u = (j + .5) * q.L / n + r.r(-.3, .3); const inWrap = wrap && ((side < 0 && s == 3 && u > q.L - wrap) || (side > 0 && s == 1 && u < wrap)); const w = inWrap ? 1.9 : r.pick([.7, 1.3, 1.5]), h = inWrap ? 2.2 : w < 1 ? .8 : 1.3; const v = r(); win(b, d, q, u, y + (inWrap ? .05 : 1.0), w, h, r, { fancy: v < .7, dice: v < .25, sill: !inWrap, shut: r.ch(.3) ? r.r(.3, 1) : 0 }); if (!inWrap && r.ch(.42)) ac(d, q, u + w / 2 + .75, y + r.r(.3, 1.4), r); } }
  const q = f[2], n = Math.max(2, Math.round(q.L / 4)); for (let j = 0; j < n; j++) { const u = (j + .5) * q.L / n; if (j % 2) { fb(b, q, u - 1.5, u + 1.5, y - .12, y + 1.0, 0, 1.1, col, S.plaster); if (r.ch(.4)) fq(b, q, u - 1.4, u + 1.4, y + 1, y + fh - .2, 1.02, 0xe2dccb, S.shutter); if (r.ch(.55)) laundry(d, q, u - 1.4, u + 1.4, y, 1.1, r); } else { win(b, d, q, u, y + 1, 1.4, 1.3, r, { fancy: j % 4 == 0 }); if (r.ch(.5)) ac(d, q, u + 1.3, y + .5, r); } }
  if (r.ch(.5)) fb(d, q, .5, .62, y, y + fh, 0, .12, 0x9c9789, S.paint);
}
/* ---- 1960s "shikun" block with enclosed trissim balconies ---- */
export function block60(b, d, w, dp, fl, r, o) {
  const g = o.shop ? 3.9 : 2.9, fh = 3.0, H = g + fl * fh, col = o.col ?? r.pick(WHITES), acc = r.pick([0xb9ab92, 0xa3978a, 0xc4b08a, 0x9fa8a4, col]), f = faces(w, dp); let spots = [];
  if (o.shop) { b.box(0, 0, 0, w, g, dp, col, S.plaster, 15); spots = storefront(b, d, f[0], .15, g - .15, r, o.sign); } else { b.box(0, 0, -dp * .1, w * .55, g, dp * .7, acc, S.plaster, 15); const n = Math.round(w / 4); for (let i = 0; i <= n; i++) for (const z of [dp / 2 - .4, -dp / 2 + .4]) b.box(-w / 2 + .3 + i * (w - .6) / n, 0, z, .35, g, .6, 0xcac3b4, S.plaster, 15); b.quad([-w / 2, g, -dp / 2], [w / 2, g, -dp / 2], [w / 2, g, dp / 2], [-w / 2, g, dp / 2], 0xb5afa2, S.plaster); }
  b.box(0, g, 0, w, fl * fh, dp, col, S.plaster, 15); const n = Math.max(2, Math.round(w / 6)), L = w / n;
  for (let i = 0; i < fl; i++) { const y = g + i * fh; fb(b, f[0], 0, w, y - .12, y + .06, 0, 1.25, 0xd6d0c2, S.plaster);
    for (let j = 0; j < n; j++) { const a = j * L; fb(b, f[0], a + .12, a + L * .58, y + .06, y + 1.02, .9, 1.22, acc, S.plaster); fq(b, f[0], a + .12, a + L * .58, y + .06, y + fh - .1, 0.02, 0x6a655b, S.plaster); const t = r(); if (t < .62) { const k = r.r(.35, 1); fq(b, f[0], a + .14, a + L * .57, y + fh - .12 - (fh - 1.1) * k, y + fh - .12, 1.18, r.pick([0xe8e2d2, 0xd3ccba, 0xf0ede4, 0xc9c0a8]), S.shutter); } win(b, d, f[0], a + L * .35, y + .1, 2.2, 2.2, r, { sill: false, o: .05 }); win(b, d, f[0], a + L * .8, y + 1, 1.5, 1.3, r, { shut: r.ch(.4) ? r.r(.3, .9) : 0 }); if (r.ch(.5)) ac(d, f[0], a + L * .8, y + .25, r); fb(b, f[0], a - .08, a + .08, y, y + fh, 0, 1.25, col, S.plaster); if (r.ch(.25)) laundry(d, f[0], a + .3, a + L * .5, y, 1.22, r); }
    fb(b, f[0], w - .16, w, y, y + fh, 0, 1.25, col, S.plaster); sideback(b, d, f, y, fh, r, col); }
  dress(b, d, f, w, dp, g, fl, fh, col, o.shop, !o.shop); const hut = roof(b, d, w, dp, H, col, r, o.rot, { n: 3 + fl * .7 | 0 }); return { H, spots, hut };
}
/* ---- 1920s eclectic: arches, cornices, pilasters, sometimes a tiled roof ---- */
export function eclectic(b, d, w, dp, fl, r, o) {
  const g = o.shop ? 4.2 : 3.6, fh = 3.9, H = g + fl * fh, col = o.col ?? r.pick(PASTEL), tr = 0xf1eadb, f = faces(w, dp); let spots = [];
  b.box(0, 0, 0, w, H, dp, col, S.plaster, 15); if (o.shop) spots = storefront(b, d, f[0], .15, g - .3, r, o.sign); else for (let i = 0; i < 4; i++) win(b, d, f[0], (i + .5) * w / 4, .9, 1.3, 2, r, { ring: tr });
  for (const q of [f[0], f[1], f[3]]) for (let i = 0; i <= fl; i++) fb(b, q, -.12, q.L + .12, g + i * fh - .16, g + i * fh + .06, 0, i == fl ? .42 : .16, tr, S.plaster);
  const n = Math.max(3, Math.round(w / 3.6)) | 1; for (let i = 0; i < fl; i++) { const y = g + i * fh; for (let j = 0; j < n; j++) { const u = (j + .5) * w / n, mid = Math.abs(j - (n - 1) / 2) < 1.1; win(b, d, f[0], u, y + (mid ? .1 : .9), 1.15, mid ? 2.5 : 1.8, r, { ring: tr }); // arched head
        const A = []; for (let k = 0; k <= 8; k++) { const a = Math.PI * k / 8; A.push([u - Math.cos(a) * .72, y + 2.65 + Math.sin(a) * .5]); } for (let k = 0; k < 8; k++) { d.quad(P(f[0], A[k][0], A[k][1], .14), P(f[0], (A[k][0] - u) * .8 + u, (A[k][1] - y - 2.65) * .72 + y + 2.65, .14), P(f[0], (A[k + 1][0] - u) * .8 + u, (A[k + 1][1] - y - 2.65) * .72 + y + 2.65, .14), P(f[0], A[k + 1][0], A[k + 1][1], .14), tr, S.plaster); } fb(d, f[0], u - .95, u - .78, y + .9, y + 2.7, 0, .06, r.ch(.5) ? 0x4f7a6a : 0x3f6a8a, S.shutter); fb(d, f[0], u + .78, u + .95, y + .9, y + 2.7, 0, .06, 0x4f7a6a, S.shutter); }
    const a = w * .5 - w / n * 1.35, e = w * .5 + w / n * 1.35; fb(b, f[0], a, e, y - .14, y + .04, 0, 1.15, tr, S.plaster); rail(d, f[0], a, e, y, 1.12, 0x2b2d2e); sideback(b, d, f, y + .2, fh - .4, r, col); }
  if (r.ch(.45)) { const h = 2.6, W = w / 2 + .5, D = dp / 2 + .5, y = H + .06, c = 0xb4552f; const A = [-W, y, D], B = [W, y, D], C = [W, y, -D], E = [-W, y, -D], p = [-W + D * .9, y + h, 0], q = [W - D * .9, y + h, 0]; const ok = p[0] < q[0]; const t0 = ok ? p : [0, y + h, 0], t1 = ok ? q : [0, y + h, 0]; b.quad(A, B, t1, t0, c, S.tile); b.quad(C, E, t0, t1, c, S.tile); b.quad(B, C, t1, t1, c, S.tile); b.quad(E, A, t0, t0, c, S.tile); return { H: H + h, spots, tiled: true }; }
  fb(b, f[0], w * .32, w * .68, H, H + 1.9, -.3, .05, tr, S.plaster); dress(b, d, f, w, dp, g, fl, fh, col, o.shop); const hut = roof(b, d, w, dp, H + .06, col, r, o.rot, { n: 3 }); return { H, spots, hut };
}
/* ---- Contemporary glass tower / hotel slab ---- */
export function tower(b, d, w, dp, H, r, o) {
  const f = faces(w, dp), tint = o.tint ?? r.pick([0x7fa3b5, 0x6f94a8, 0x8fb0b8, 0x5f8094, 0x9ab6bd, 0x88999f]), st = o.style ?? r.pick([0, 0, 1, 2]), g = 6, fh = 3.6; let spots = [];
  b.box(0, 0, 0, w * .9, g, dp * .9, r() * 0xffffff | 0, S.shop, 15); for (const x of [-w / 2 + .6, -w / 6, w / 6, w / 2 - .6]) for (const z of [-dp / 2 + .6, dp / 2 - .6]) b.cyl(x, 0, z, .5, g, 0xd9d6cf, S.paint, 10);
  b.quad([-w / 2, g, -dp / 2], [w / 2, g, -dp / 2], [w / 2, g, dp / 2], [-w / 2, g, dp / 2], 0xd8d6d0, S.paint); const n = Math.floor((H - g) / fh), top = g + n * fh;
  b.box(0, g, 0, w, n * fh, dp, tint, S.curtain, 15);
  if (st == 1) for (const q of f) for (let i = 0; i <= n; i++) fb(b, q, -.3, q.L + .3, g + i * fh - .28, g + i * fh + .1, 0, i % 1 ? .3 : .55, 0xf0efea, S.paint);
  if (st == 2) for (const q of f) { const k = Math.round(q.L / 3); for (let i = 0; i <= k; i++) { const u = i * q.L / k; fb(b, q, u - .13, u + .13, g, top + 2, 0, .5, 0xe8e6e0, S.paint); } }
  if (st == 0 && r.ch(.6)) { const u = f[0].L; for (const q of [f[0], f[2]]) for (let i = 1; i < n; i++) if (i % 9) { fb(b, q, u * .08, u * .92, g + i * fh - .2, g + i * fh, 0, 1.5, 0xf2f1ec, S.paint); fq(b, q, u * .08, u * .92, g + i * fh, g + i * fh + 1.05, 1.46, 0x9fc0c4, S.curtain); } }
  const crown = r.ch(.5); if (crown) { b.box(0, top, 0, w * .72, 7.2, dp * .72, tint, S.curtain, 31, 0xc9c7c0, S.roof); b.box(0, top + 7.2, 0, w * .3, 3, dp * .4, 0xcfcdc7, S.paint); b.quad([-w / 2, top, dp / 2], [w / 2, top, dp / 2], [w / 2, top, -dp / 2], [-w / 2, top, -dp / 2], 0xc9c6bc, S.roof); for (const q of f) fb(b, q, 0, q.L, top, top + 1.2, -.2, 0, tint, S.curtain); }
  else { b.quad([-w / 2, top, dp / 2], [w / 2, top, dp / 2], [w / 2, top, -dp / 2], [-w / 2, top, -dp / 2], 0xc9c6bc, S.roof); for (const q of f) { fb(b, q, 0, q.L, top, top + 2.4, -.25, .02, 0xe8e6e0, S.paint); } b.box(-w * .15, top, 0, w * .3, 3.4, dp * .4, 0xd3d1ca, S.paint); for (let i = 0; i < 4; i++) d.box(w * .15 + i * 2, top, -dp * .15, 1.5, 1.6, 2.4, 0xbfc1c0, S.metal); }
  b.box(w * .12, top + 3, 0, .12, 9, .12, 0xc84a3c, S.paint, 15); b.box(w * .12, top + 12, 0, .4, .4, .4, 0xff2a18, S.lamp, 63); return { H: top, spots, crown, pad: [w * .22, dp * .3] };
}
/* ---- Seafront hotel slab with sea balconies ---- */
export function hotel(b, d, w, dp, fl, r, o) {
  const f = faces(w, dp), g = 7, fh = 3.1, H = g + fl * fh, col = o.col ?? r.pick([0xf0ede5, 0xe4ddcf, 0xd8cfbd, 0xf4f2ec]); b.box(0, 0, 0, w * 1.0, g, dp * 1.0, 0x778899, S.shop, 15); fb(b, f[0], -1, w + 1, g - 1.1, g, 0, 3, 0xf0eee8, S.paint);
  b.box(0, g, 0, w, fl * fh, dp, col, S.plaster, 15); const n = Math.round(w / 4), L = w / n;
  for (const q of [f[0], f[2]]) for (let i = 0; i < fl; i++) { const y = g + i * fh; if (o.rainbow && q === f[2]) continue; for (let j = 0; j < n; j++) win(b, d, q, (j + .5) * L, y + .08, 2.9, 2.35, r, { fancy: false }); fb(b, q, .1, w - .1, y - .16, y + .02, 0, 1.6, 0xf3f1eb, S.paint); if (o.solid) fb(b, q, .1, w - .1, y + .02, y + 1, 1.48, 1.6, col, S.plaster); else fq(b, q, .1, w - .1, y + .02, y + 1.02, 1.56, 0x9fc6cc, S.curtain); for (let j = 0; j <= n; j++) fb(d, q, Math.max(0, j * L - .07), Math.min(w, j * L + .07), y, y + fh - .16, 0, 1.5, col, S.plaster); }
  if (o.rainbow) fq(b, f[2], 0, w, g, H, .06, 0xffffff, S.rainbow);
  for (const q of [f[1], f[3]]) for (let i = 0; i < fl; i++) for (let j = 0; j < 2; j++) win(b, d, q, q.L * (.3 + j * .4), g + i * fh + .9, 1.2, 1.4, r, { fancy: false }); roof(b, d, w, dp, H, col, r, o.rot, { n: 0, tanks: false }); return { H, spots: [] };
}
/* ---- Old Jaffa: thick stone walls, small arched openings, domes ---- */
export function jaffa(b, d, w, dp, H, r, o) {
  const f = faces(w, dp), col = r.pick([0xd2b78a, 0xc9ab7c, 0xdcc59c, 0xbf9f70]); b.box(0, -6, 0, w, H + 6, dp, col, S.stone, 15); b.quad([-w / 2, H - .05, dp / 2], [w / 2, H - .05, dp / 2], [w / 2, H - .05, -dp / 2], [-w / 2, H - .05, -dp / 2], 0xd9ccb2, S.roof); for (const q of f) { fb(b, q, 0, q.L, H - .05, H + .8, -.4, .02, col, S.stone); const n = Math.max(1, Math.round(q.L / 4)); for (let y = 1.2; y < H - 2.4; y += 3.7) for (let j = 0; j < n; j++) if (r.ch(.75)) { const u = (j + .5) * q.L / n; win(b, d, q, u, y, .95, 1.7, r, { ring: 0xe6d3ab }); if (r.ch(.5)) { fb(d, q, u - .98, u - .5, y, y + 1.7, 0, .07, 0x2f6f8f, S.shutter); fb(d, q, u + .5, u + .98, y, y + 1.7, 0, .07, 0x2f6f8f, S.shutter); } } }
  const domed = r.ch(.3); if (domed) { const R = Math.min(w, dp) * .3; dome(b, 0, H, 0, R, r.pick([0xe9dfc8, 0xd6c096])); } return { H, spots: [], domed };
}
export function dome(b, x, y, z, R, col, m = S.plaster, k = .8) { let pr = R, py = y; for (let i = 1; i <= 7; i++) { const a = i / 7 * Math.PI / 2, r = R * Math.cos(a), h = y + R * k * Math.sin(a); b.cyl(x, py, z, pr, h - py, col, m, 18, Math.max(.02, r), false); pr = Math.max(.02, r); py = h; } }
export { pipe, tuft, fq, fb, faces, win, rail, storefront, PASTEL, WHITES, palmPot };
