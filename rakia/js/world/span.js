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
// road surface of a small bridge at a point, or -Infinity
export function roadOver(list, x, z) { for (const [bx, bz, ux, uz, p] of list) { const dx = x - bx, dz = z - bz, a = dx * ux + dz * uz; if (a < p[0][0] || a > p[3][0] || Math.abs(dx * uz - dz * ux) > 6) continue; for (let i = 0; i < 3; i++) if (a <= p[i + 1][0]) return mix(p[i][1], p[i + 1][1], (a - p[i][0]) / (p[i + 1][0] - p[i][0])); } return -Infinity; }
