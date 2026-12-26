// The map as pure data: street grid, winding roads, terrain heights. No rendering here.
import { clamp, lerp, sstep, fbm, ridge, noise } from './core.js';
export const HALF = 1500, CELL = 2, N = HALF * 2 / CELL + 1, SEA = 0;
export const GU = [-600, -470, -350, -240, -120, 0, 130, 250, 370, 490, 610], GV = [-420, -310, -205, -95, 10, 120, 225, 330, 420, 500];
const mU = new Set([2, 5, 8]), mV = new Set([4, 9]);
export const isMainU = i => mU.has(i), isMainV = j => mV.has(j);
export const hwU = GU.map((_, i) => mU.has(i) ? 8.4 : 6.2), hwV = GV.map((_, j) => mV.has(j) ? 8.4 : 6.2);
export const NU = GU.length, NV = GV.length, SIDE = 4.5, CURB = .15;
const wx = v => 22 * Math.sin(v / 190 + .5), wz = u => 16 * Math.sin(u / 230);
export const warp = (u, v) => [u + wx(v), v + wz(u)];
export function unwarp(x, z) { let u = x, v = z; for (let i = 0; i < 4; i++) { const nu = x - wx(v); v = z - wz(u); u = nu; } return [u, v]; }
export const cityYaw = (u, v) => { const [a, b] = warp(u - 3, v), [c, d] = warp(u + 3, v); return Math.atan2(-(d - b), c - a); };
const E0 = GU[0] - hwU[0], E1 = GU[NU - 1] + hwU[NU - 1], F0 = GV[0] - hwV[0], F1 = GV[NV - 1] + hwV[NV - 1];
export const EDGE = [E0, E1, F0, F1];
export const coastS = x => 645 + 26 * Math.sin(x / 210) + 12 * Math.sin(x / 83) - 205 * sstep(680, 780, x) * (1 - sstep(1080, 1230, x));
export function coastDist(x, z) { const r = Math.hypot(x, z), a = Math.atan2(z, x); return Math.min(1335 + 62 * Math.sin(3 * a + 1) + 42 * Math.sin(5 * a) + 26 * Math.sin(11 * a + 2) - r, coastS(x) - z); }
export const PORT = { x0: 700, x1: 1000, z0: 256, z1: 432, y: 3.3 };
const cityH = (x, z) => 4.4 + 12 * sstep(430, -470, z) + 1.1 * Math.sin(x / 170) * Math.cos(z / 210);
function baseH(x, z) {
  const s = coastDist(x, z); let h = s < 0 ? Math.max(-16, s * .13) : 3.5 * sstep(0, 62, s) + Math.min(s, 6) * .02;
  if (s > 0) {
    const m = clamp(sstep(-440, -800, z) + .75 * sstep(-690, -960, x) * sstep(520, 180, z) + .5 * sstep(720, 1050, x) * sstep(180, -120, z), 0, 1.05);
    if (m > 0) h += m * sstep(0, 230, s) * (24 + 205 * ridge(x / 640 + 3.1, z / 640 + 7.7, 6) + 26 * fbm(x / 130, z / 130, 4));
    h += sstep(30, 120, s) * 1.6 * fbm(x / 70, z / 70, 3);
  }
  const [u, v] = unwarp(x, z), dx = Math.max(E0 - 10 - u, 0, u - E1 - 10), dz = Math.max(F0 - 10 - v, 0, v - F1 - 10), d = Math.hypot(dx, dz);
  if (d < 130) { const w = 1 - sstep(0, 130, d); if (v > F1) h = lerp(h, cityH(x, z), w * sstep(4, 60, s)); else h = lerp(h, cityH(x, z), w); }
  return h;
}
// ---- winding roads outside the grid
const node = (i, j) => warp(GU[i], GV[j]);
const defs = [
  { a: [0, 0], b: [10, 0], hw: 4.3, name: 'דרך הרכס', p: [[-690, -500], [-740, -640], [-590, -735], [-640, -880], [-430, -950], [-270, -850], [-130, -970], [60, -1035], [235, -925], [390, -1000], [565, -895], [530, -755], [690, -640], [700, -500]] },
  { a: [0, 4], b: [0, 8], hw: 4.3, name: 'דרך הכרמים', p: [[-740, 5], [-890, -70], [-1040, 10], [-1090, 170], [-1000, 330], [-850, 400], [-720, 420]] },
  { a: [10, 6], b: [10, 3], hw: 4.6, name: 'שדרת הנמל', p: [[720, 250], [860, 246], [1010, 240], [1090, 150], [1050, 0], [910, -110], [760, -105]] }];
function catmull(pts, step) {
  const out = []; const at = i => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) { const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), n = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step * 1.05); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(c => .5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3))); } }
  out.push(pts[pts.length - 1]); return out;
}
export const roads = defs.map(d => {
  const pts = catmull([node(...d.a), ...d.p, node(...d.b)], 4), n = pts.length, s = [0]; for (let i = 1; i < n; i++) s[i] = s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let h = pts.map(p => Math.max(3.4, baseH(p[0], p[1]))); const raw = h.slice();
  for (let it = 0; it < 90; it++) { const q = h.slice(); for (let i = 1; i < n - 1; i++) { const e = Math.min(i, n - 1 - i); if (e > 12) q[i] = (h[i - 1] + h[i] * 2 + h[i + 1]) / 4; } h = q; }
  const L = s[n - 1]; for (let i = 0; i < n; i++) { const e = Math.min(s[i], L - s[i]); h[i] = lerp(raw[i], h[i], sstep(20, 90, e)); }
  for (let k = 0; k < 2; k++) { for (let i = 1; i < n; i++) h[i] = clamp(h[i], h[i - 1] - .5, h[i - 1] + .5); for (let i = n - 2; i >= 0; i--) h[i] = clamp(h[i], h[i + 1] - .5, h[i + 1] + .5); }
  const nx = [], nz = []; for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); nx[i] = -(b[1] - a[1]) / l; nz[i] = (b[0] - a[0]) / l; }
  return { ...d, pts, s, h, L, nx, nz };
});
// ---- the prison: a level yard beside the vineyard road, with a strip leading to its gate
export const PRISON = { x: -975, z: 172, hx: 62, hz: 52, y: 0, w: -1085 };
export const prisonDist = (x, z) => Math.min(Math.hypot(Math.max(Math.abs(x - PRISON.x) - PRISON.hx, 0), Math.max(Math.abs(z - PRISON.z) - PRISON.hz, 0)), Math.hypot(Math.max(PRISON.w - x, 0, x - PRISON.x), Math.max(Math.abs(z - PRISON.z - 4) - 4.5, 0)));
// ---- height field
export const H = new Float32Array(N * N), RD = new Float32Array(N * N).fill(99);
export function buildHeights() {
  const n4 = HALF * 2 / 4 + 1, c = new Float32Array(n4 * n4);
  for (let j = 0; j < n4; j++) for (let i = 0; i < n4; i++) c[j * n4 + i] = baseH(i * 4 - HALF, j * 4 - HALF);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = i >> 1, b = j >> 1, a1 = Math.min(a + 1, n4 - 1), b1 = Math.min(b + 1, n4 - 1), fx = (i & 1) / 2, fy = (j & 1) / 2; H[j * N + i] = lerp(lerp(c[b * n4 + a], c[b * n4 + a1], fx), lerp(c[b1 * n4 + a], c[b1 * n4 + a1], fx), fy); }
  // harbour platform
  for (let j = 0; j < N; j++) { const z = j * CELL - HALF; if (z < PORT.z0 - 40 || z > PORT.z1) continue; for (let i = 0; i < N; i++) { const x = i * CELL - HALF; const d = Math.hypot(Math.max(PORT.x0 - x, 0, x - PORT.x1), Math.max(PORT.z0 - z, 0)); if (d < 30) H[j * N + i] = lerp(PORT.y, H[j * N + i], sstep(0, 30, d)); } }
  // carve roads
  const RH = new Float32Array(N * N);
  for (const r of roads) for (let k = 0; k < r.pts.length - 1; k++) {
    const [ax, az] = r.pts[k], [bx, bz] = r.pts[k + 1], R = 30, i0 = Math.max(0, Math.floor((Math.min(ax, bx) - R + HALF) / CELL)), i1 = Math.min(N - 1, Math.ceil((Math.max(ax, bx) + R + HALF) / CELL)), j0 = Math.max(0, Math.floor((Math.min(az, bz) - R + HALF) / CELL)), j1 = Math.min(N - 1, Math.ceil((Math.max(az, bz) + R + HALF) / CELL)), dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = i * CELL - HALF, z = j * CELL - HALF, t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), d = Math.hypot(x - ax - dx * t, z - az - dz * t) - r.hw, q = j * N + i; if (d < RD[q]) { RD[q] = d; RH[q] = lerp(r.h[k], r.h[k + 1], t); } }
  }
  for (let q = 0; q < N * N; q++) if (RD[q] < 25) { const x = (q % N) * CELL - HALF, z = (q / N | 0) * CELL - HALF; if (inCity(x, z, 0)) continue; H[q] = lerp(RH[q], H[q], sstep(2.5, 25, RD[q])); }
  { let b = 1e9; for (const r of roads) r.pts.forEach((p, k) => { const d = Math.hypot(p[0] - PRISON.w, p[1] - PRISON.z - 4); if (d < b) { b = d; PRISON.y = r.h[k] + .05; } }); }
  for (let j = 0; j < N; j++) { const z = j * CELL - HALF; if (Math.abs(z - PRISON.z) > PRISON.hz + 48) continue; for (let i = 0; i < N; i++) { const x = i * CELL - HALF, d = prisonDist(x, z), q = j * N + i; if (d < 44) H[q] = lerp(PRISON.y, H[q], Math.max(sstep(7, 44, d), 1 - sstep(1.5, 7, RD[q]))); } }
}
export function sample(A, x, z) { const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001), i = fx | 0, j = fz | 0, a = fx - i, b = fz - j, q = j * N + i; return (A[q] * (1 - a) + A[q + 1] * a) * (1 - b) + (A[q + N] * (1 - a) + A[q + N + 1] * a) * b; }
export const heightAt = (x, z) => sample(H, x, z);
export function inCity(x, z, pad = 0) { const [u, v] = unwarp(x, z); return u > E0 - pad && u < E1 + pad && v > F0 - pad && v < F1 + pad; }
export function blockAt(u, v) { // -> [i,j] when standing on a kerbed block, else null
  let i = -1, j = -1; for (let k = 0; k < NU - 1; k++) if (u > GU[k] + hwU[k] && u < GU[k + 1] - hwU[k + 1]) { i = k; break; } if (i < 0) return null;
  for (let k = 0; k < NV - 1; k++) if (v > GV[k] + hwV[k] && v < GV[k + 1] - hwV[k + 1]) { j = k; break; } return j < 0 ? null : [i, j];
}
export const blockRect = (i, j) => [GU[i] + hwU[i], GU[i + 1] - hwU[i + 1], GV[j] + hwV[j], GV[j + 1] - hwV[j + 1]];
export const platforms = []; // {x,z,c,s,hx,hz,top}
// shops that take the ground floor of a real building: block -> [kind, where along its south side]
export const SITES = { '4,8': [['gun', .78]], '5,8': [['wear', .3], ['med', .75]], '6,8': [['moto', .4]], '7,8': [['auto', .45]], '8,5': [['gun', .5]], '4,7': [['bank', .5]], '6,6': [['wear', .5]], '6,0': [['gun', .5]], '7,3': [['med', .5]], '7,7': [['med', .4]] };
export const parks = new Set();
export function ground(x, z, y = 1e9) {
  let h = heightAt(x, z), type = 'grass'; const [u, v] = unwarp(x, z);
  if (u > E0 - SIDE && u < E1 + SIDE && v > F0 - SIDE && v < F1 + SIDE + (u > E0 && u < E1 ? 3 : 0)) { // the seafront pavement is wider
    if (u < E0 || u > E1 || v < F0 || v > F1) { if (!rimGap(u, v)) { h += CURB; type = 'walk'; } else type = 'road'; }
    else { const b = blockAt(u, v); if (b) { const r = blockRect(...b), R = 5, du = Math.max(r[0] + R - u, u - r[1] + R, 0), dv = Math.max(r[2] + R - v, v - r[3] + R, 0); if (du * du + dv * dv < R * R) { h += CURB; type = parks.has(b[0] + ',' + b[1]) && Math.min(u - r[0], r[1] - u, v - r[2], r[3] - v) > SIDE ? 'grass' : 'walk'; } else type = 'road'; } else type = 'road'; }
  } else { const rd = sample(RD, x, z); if (rd < .6) type = 'road'; else if (h < 3 && coastDist(x, z) < 80) type = h < -.3 ? 'water' : 'sand'; else if (x > PORT.x0 && x < PORT.x1 && z > PORT.z0 && z < PORT.z1) type = 'road'; else if (prisonDist(x, z) < .3) { type = 'road'; h = Math.max(h, PRISON.y + .03); } }
  for (const p of platforms) { const dx = x - p.x, dz = z - p.z, a = dx * p.c - dz * p.s, b = dx * p.s + dz * p.c; if (Math.abs(a) >= p.hx || Math.abs(b) >= p.hz) continue; const t = p.rise ? p.rise(b) : p.top; if (t > h && y > t - .8) { h = t; type = p.type || 'wood'; } }
  return { y: h, type };
}
const gaps = defs.flatMap(d => [d.a, d.b]);
export function rimGap(u, v) { for (const [i, j] of gaps) if (Math.abs(u - GU[i]) < 26 && Math.abs(v - GV[j]) < 7.5 && (u < E0 || u > E1)) return true; return false; }
export { gaps, noise };
export const districtOf = (i, j) => { const u = (GU[i] + GU[i + 1]) / 2, v = (GV[j] + GV[j + 1]) / 2; if (j === 8) return 'coast'; if (Math.abs(u - 5) < 260 && v < 170 && v > -330) return 'downtown'; if (u < -340) return 'homes'; if (u > 260) return 'old'; return 'mid'; };
export const districtNames = { downtown: 'מרכז הענבר', coast: 'הטיילת', homes: 'גבעת הדקל', old: 'העיר העתיקה', mid: 'רובע המפרש' };
const nV = ['רחוב הצפון', 'רחוב הזית', 'רחוב האלון', 'רחוב הברוש', 'שדרות הענבר', 'רחוב התאנה', 'רחוב המלח', 'רחוב הסירות', 'רחוב הדייגים', 'טיילת הגלים'], nU = ['רחוב השקד', 'רחוב הגפן', 'שדרת הדקלים', 'רחוב הרימון', 'רחוב הצדף', 'שדרת המגדלור', 'רחוב הקורל', 'רחוב השחף', 'שדרת המפרש', 'רחוב העוגן', 'רחוב הנמל'];
export function placeName(x, z) {
  if (inCity(x, z, 4)) { const [u, v] = unwarp(x, z); let best = 1e9, n = ''; GU.forEach((g, i) => { const d = Math.abs(u - g); if (d < best) { best = d; n = nU[i]; } }); GV.forEach((g, j) => { const d = Math.abs(v - g); if (d < best) { best = d; n = nV[j]; } }); let i = clamp(GU.findIndex(g => g > u) - 1, 0, NU - 2), j = clamp(GV.findIndex(g => g > v) - 1, 0, NV - 2); if (u > GU[NU - 1]) i = NU - 2; if (v > GV[NV - 1]) j = NV - 2; return [n, districtNames[districtOf(i, j)]]; }
  for (const r of roads) for (let k = 0; k < r.pts.length; k += 4) if (Math.hypot(r.pts[k][0] - x, r.pts[k][1] - z) < 26) return [r.name, z < -430 ? 'הרי הרכס' : x > 600 ? 'הנמל' : 'הכפרים'];
  if (prisonDist(x, z) < 12) return ['כלא הכרמים', 'הכפרים']; if (coastDist(x, z) < 0) return ['הים הפתוח', 'מפרץ ענבר']; if (x > 690 && z > 200) return ['רציף המכולות', 'הנמל']; if (z > 500) return ['חוף הזהב', 'הטיילת']; return [z < -430 ? 'שביל ההר' : 'שדות', z < -430 ? 'הרי הרכס' : 'הכפרים'];
}
