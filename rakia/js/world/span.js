// Bridges as numbers: the great bridge over the bay of Nova and the small ones where a road crosses a river. Sizes, heights, and what an aircraft can hit. No drawing here.
import { mix } from '../core.js';
// centre of the bridge, unit vector from the city to the west bank, half the length of the deck, road height in the middle and at the ends, half the width,
// depth of the girder, distance of the towers from the middle, their height, height at which the two legs become one
export const BAY = { x: -19420, z: 815, ux: -0.9507, uz: -0.3101, half: 1086, top: 54, low: 7.6, wide: 15, girder: 3.5, tower: 320, mast: 196, join: 126, stays: 16 };
const B = BAY;
export const along = (x, z) => [(x - B.x) * B.ux + (z - B.z) * B.uz, (x - B.x) * B.uz - (z - B.z) * B.ux]; // [u along, t across]
export const onBay = (u, t) => [B.x + B.ux * u + B.uz * t, B.z + B.uz * u - B.ux * t];
export const bayY = u => B.low + (B.top - B.low) * (1 - (u / B.half) ** 2);
// how far a tower leg stands from the middle line at a height
export const leg = y => y < 44 ? mix(13.5, 18.4, (y + 10) / 54) : mix(18.4, 2.4, Math.min(1, (y - 44) / (B.join - 44)));
// stay cable i of a tower: distance of its foot from the tower, height of its head; feet at the deck edge, heads at the mast
export const stay = i => [30 + i * 18.6, 134 + i * 3.7];
export const FOOT = 14.3, HEAD = 1.7, PIER0 = 640, PIER = 42;
// ground under the land ends stays free of houses and trees
export const bayFree = (x, z, r = 0) => { const dx = x - B.x, dz = z - B.z; if (dx * dx + dz * dz > 1.7e6) return true; const [u, t] = along(x, z), a = Math.abs(u); return !(a > 560 && a < B.half + 34 + r && Math.abs(t) < 18 + r); };
export const underBay = P => { const [u, t] = along(P[0], P[2]), a = Math.abs(u); return a < 690 && Math.abs(a - B.tower) > 9 && Math.abs(t) < 13 && P[1] > 0 && P[1] < bayY(u) - B.girder; };
function touch(x, y, z) {
  const [u, t] = along(x, z), v = Math.abs(u), a = Math.abs(t); if (v > B.half || a > 24 || y > B.mast + 3) return null; const yd = bayY(u), p = Math.abs(v - B.tower);
  if (a < B.wide + 0.2 && y < yd + 1.1 && y > yd - B.girder) return 'bridge';
  if (p < 3.4) { if (y > B.join ? a < 3 : Math.abs(a - leg(y)) < 2.1) return 'bridge'; if (y < yd - 3 && y > yd - 8 && a < 18) return 'bridge'; }
  if (p < 11 && y < 3.6 && a < 23) return 'bridge';
  if (v > PIER0 - 2 && y < yd && a < 6.6 && Math.abs((v - PIER0 + PIER / 2) % PIER - PIER / 2) < 1.5) return 'bridge';
  if (y > yd + 1 && a < 15 && p > 3.4) { const tower = u > 0 ? B.tower : -B.tower, out = Math.sign(u - tower); for (let i = 0; i < B.stays; i++) { const [f, h] = stay(i); if (f < p) continue; const k = (f - p) / (f - HEAD), yf = bayY(tower + out * f); if (Math.abs(mix(yf, h, k) - y) < 5 && Math.abs(a - mix(FOOT, HEAD, k)) < 0.8) return 'cable'; } }
  return null;
}
export function hitBay(P, f) {
  const dx = P[0] - B.x, dz = P[2] - B.z; if (P[1] > 240 || dx * dx + dz * dz > 1.3e6) return null; const [, t] = along(P[0], P[2]); if (Math.abs(t) > 64) return null;
  const R = f.right, W = f.up, F = f.fwd; for (const q of f.f.hull) for (const k of [1, 0.75, 0.5, 0.25]) { const a = q[0] * k, b = q[1] * k, c = q[2] * k, h = touch(P[0] + R[0] * a + W[0] * b - F[0] * c, P[1] + R[1] * a + W[1] * b - F[1] * c, P[2] + R[2] * a + W[2] * b - F[2] * c); if (h) return h; } return null;
}
export function hitSpan(wd, P, f) { // wing tips, nose and tail against the small bridges
  for (const b of lay(wd)) { if (Math.abs(P[0] - b.x) > b.r + 35 || Math.abs(P[2] - b.z) > b.r + 35 || P[1] > b.y + 45) continue; const R = f.right, W = f.up, F = f.fwd; for (const q of f.f.hull) { const x = P[0] + R[0] * q[0] + W[0] * q[1] - F[0] * q[2], y = P[1] + R[1] * q[0] + W[1] * q[1] - F[1] * q[2], z = P[2] + R[2] * q[0] + W[2] * q[1] - F[2] * q[2], r = roadOver([b], x, z); if (y < r + 0.8 && y > r - 1.2) return 'bridge'; } } return null;
}
// The small bridges, laid over the real ground. Each: {x, z, y, r: reach, w: half width, road: half width of the road, city, n: first and last station of the span, S: stations [x, z, tx, tz, y, along] every few metres}.
// wd.bridges holds [road, distance along it, half length] for a country road, [x, z, ux, uz, half length, half width of the street, pavement] in the city.
const STEP = 6;
function onRoad(wd, n, s0) { // point of a road at a distance from s0; past its end it goes on along the road that starts there, or straight ahead
  const pts = Q => { const q = []; for (let i = 0; i < Q.length; i += 2) q.push([Q[i], Q[i + 1]]); return q; }, R = wd.roads[n], P = pts(R);
  const on = (a, b) => { let best = 0.4, out = null; const l = Math.hypot(a[0] - b[0], a[1] - b[1]); for (const Q of wd.roads) if (Q !== R) { const q = pts(Q); for (const e of [q, q.slice().reverse()]) { if (Math.hypot(e[0][0] - a[0], e[0][1] - a[1]) > 30) continue; const m = Math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]), c = ((a[0] - b[0]) * (e[1][0] - e[0][0]) + (a[1] - b[1]) * (e[1][1] - e[0][1])) / l / m; if (c > best) { best = c; out = e.slice(1, 8); } } } return out || [[a[0] + (a[0] - b[0]) / l * 200, a[1] + (a[1] - b[1]) / l * 200]]; };
  const tail = on(P[P.length - 1], P[P.length - 2]), head = on(P[0], P[1]).reverse(), A = [...head, ...P, ...tail]; let c = 0, zero = 0; const C = A.map((p, i) => { if (i) c += Math.hypot(p[0] - A[i - 1][0], p[1] - A[i - 1][1]); if (i === head.length) zero = c; return c; });
  return o => { const s = Math.max(0, Math.min(c - 1e-3, zero + s0 + o)); let a = 0, b = C.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (C[m] <= s) a = m; else b = m; } const k = (s - C[a]) / (C[b] - C[a]); return [mix(A[a][0], A[b][0], k), mix(A[a][1], A[b][1], k)]; };
}
export function lay(wd) {
  return wd.spans ||= (wd.bridges || []).map(b => {
    const city = b.length > 3, L = city ? b[4] : b[2], at = city ? o => [b[0] + b[2] * o, b[1] + b[3] * o] : onRoad(wd, b[0], b[1]), g = o => wd.height(...at(o)), rise = city ? 0.06 : 0.075, over = city ? 1.5 : 2.4;
    let y0 = g(-L) + 0.3, y1 = g(L) + 0.3; if (Math.abs(y1 - y0) > 0.18 * L) return null; let up = g(0) + over - (y0 + y1) / 2; for (let i = 0; i <= 12; i++) up = Math.max(up, g((i / 6 - 1) * L) + 0.3 - mix(y0, y1, i / 12)); up = Math.max(0, up); y0 += up; y1 += up;
    const end = (s, y) => { let o = L; while (o < L + 70 && g(s * o) < y - (o - L) * rise) o++; return [s * o, g(s * o) + 0.05]; }, K = [end(-1, y0), [-L, y0], [L, y1], end(1, y1)], O = []; for (let i = 0; i < 3; i++) { const n = Math.ceil((K[i + 1][0] - K[i][0]) / STEP); for (let k = 0; k < n; k++) O.push([mix(K[i][0], K[i + 1][0], k / n), mix(K[i][1], K[i + 1][1], k / n)]); } O.push(K[3]);
    const S = O.map(([o, y]) => { const [x, z] = at(o), p = at(o - 5), q = at(o + 5), l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [x, z, (q[0] - p[0]) / l, (q[1] - p[1]) / l, y, o]; }), [x, z] = at(0), road = city ? b[5] : 4.6;
    return { x, z, y: (y0 + y1) / 2, r: Math.max(-K[0][0], K[3][0]) + 20, w: city ? road + b[6] : 5.4, road, city, n: [S.findIndex(s => s[5] >= -L - 0.01), S.findIndex(s => s[5] >= L - 0.01)], S };
  }).filter(Boolean);
}
// place on a bridge: [road height, distance to the side] or null; r widens the search
function onSpan(b, x, z, r = 0) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz > (b.r + r) ** 2) return null; for (let i = 0; i < b.S.length - 1; i++) { const p = b.S[i], q = b.S[i + 1], L = q[5] - p[5], a = (x - p[0]) * p[2] + (z - p[1]) * p[3], t = (x - p[0]) * p[3] - (z - p[1]) * p[2]; if (a >= -(i ? 0.2 : r) && a <= L + (i === b.S.length - 2 ? r : 0.2) && Math.abs(t) < b.w + r) return [mix(p[4], q[4], Math.max(0, Math.min(1, a / L))), t]; } return null; }
export const spanFree = (wd, x, z, r = 0) => { for (const b of lay(wd)) if (onSpan(b, x, z, r + 2)) return false; return true; };
// road surface of a small bridge at a point, or -Infinity
export function roadOver(list, x, z) { for (const b of list) { const h = onSpan(b, x, z); if (h) return h[0]; } return -Infinity; }
