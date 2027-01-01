// Draws the bridges described in span.js: a cable-stayed landmark over the bay, and concrete beams over the rivers.
import { Geo, PropSet } from './props.js';
import { mix } from '../core.js';
import { BAY, bayY, leg, stay, onBay, FOOT, HEAD, PIER0, PIER } from './span.js';
const CON = [0.50, 0.49, 0.465, 0.85], PALE = [0.72, 0.715, 0.69, 0.6, 0, 0.055], DARK = [0.34, 0.335, 0.32, 0.9], ASPH = [0.062, 0.064, 0.068, 0.85], LINE = [0.60, 0.60, 0.57, 0.7], STAY = [0.80, 0.80, 0.79, 0.4, 0, 0.03], POLE = [0.42, 0.43, 0.44, 0.4, 0.7], LAMP = [1, 0.80, 0.55, 0.2, 0, 1.3], RAIL = [0.58, 0.58, 0.56, 0.55, 0.3];
// a quad that always faces the side it is meant for
function face(g, a, b, c, d, k, n) { const u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), w = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2]; if (w >= 0) g.quad(a, b, c, d, k); else g.quad(d, c, b, a, k); }
// a beam between two rectangular sections [x, y, z, width, depth]
function loft(g, p, q, k) { const S = ([x, y, z, w, d]) => [[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]], A = S(p), B = S(q), N = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(g, A[i], A[j], B[j], B[i], k, N[i]); } face(g, ...B, k, [0, 1, 0]); }
// the great bridge in its own frame: x across, z along
function bayGeo(wd, lights) {
  const g = new Geo(), W = BAY.wide, H = BAY.half, n = 92, G = BAY.girder;
  for (let i = 0; i < n; i++) { const z0 = -H + 2 * H * i / n, z1 = -H + 2 * H * (i + 1) / n, y0 = bayY(z0), y1 = bayY(z1), strip = (xa, ya, xb, yb, k, nn) => face(g, [xa, y0 + ya, z0], [xb, y0 + yb, z0], [xb, y1 + yb, z1], [xa, y1 + ya, z1], k, nn);
    strip(-W, 0, W, 0, ASPH, [0, 1, 0]); for (const s of [-1, 1]) { strip(s * W, 0, s * W, -0.9, CON, [s, 0, 0]); strip(s * W, -0.9, s * 8.4, -G, DARK, [s * 0.4, -1, 0]); strip(s * (W - 0.45), 1, s * (W - 0.45), 0, CON, [-s, 0, 0]); strip(s * W, 1, s * W, 0, RAIL, [s, 0, 0]); strip(s * (W - 0.45), 1, s * W, 1, RAIL, [0, 1, 0]); strip(s * 12.9, 0.03, s * 13.1, 0.03, LINE, [0, 1, 0]); strip(s * 0.3, 0.8, s * 0.3, 0, CON, [s, 0, 0]); } strip(-8.4, -G, 8.4, -G, DARK, [0, -1, 0]); strip(-0.3, 0.8, 0.3, 0.8, CON, [0, 1, 0]);
    for (const x of [-8.9, -4.8, 4.8, 8.9]) for (const f of [0.15, 0.65]) { const a = mix(z0, z1, f), b = a + 4.5, p = y => bayY(y) + 0.03; face(g, [x - 0.09, p(a), a], [x + 0.09, p(a), a], [x + 0.09, p(b), b], [x - 0.09, p(b), b], LINE, [0, 1, 0]); } }
  for (const P of [-BAY.tower, BAY.tower]) {
    for (const s of [-1, 1]) { const Y = [-10, 12, 30, 44, 62, 80, 98, 112, BAY.join]; for (let i = 0; i < Y.length - 1; i++) { const q = y => [s * leg(y), y, P, mix(4.2, 3.1, (y + 10) / 136), mix(7.4, 6.2, (y + 10) / 136)]; loft(g, q(Y[i]), q(Y[i + 1]), PALE); } }
    loft(g, [0, BAY.join - 5, P, 7.6, 6.2], [0, BAY.join + 9, P, 5.2, 6.2], PALE); loft(g, [0, BAY.join + 9, P, 5.2, 6.2], [0, BAY.mast - 5, P, 4.2, 5.2], PALE); loft(g, [0, BAY.mast - 5, P, 2.6, 3.4], [0, BAY.mast, P, 1.2, 1.6], POLE);
    const yd = bayY(P); g.box(0, yd - 8, P, 2 * leg(yd - 6), 3.8, 5, PALE); g.box(0, -6, P, 45, 9.2, 21, CON); g.box(0, 3.2, P, 41, 0.6, 17, CON);
    for (const o of [-1, 1]) for (let i = 0; i < BAY.stays; i++) { const [f, h] = stay(i), z = P + o * f; for (const s of [-1, 1]) g.rod([s * FOOT, bayY(z) + 0.2, z], [s * HEAD, h, P + o * 1.6], 0.17, STAY, 4); }
    const [x, z] = onBay(P, 0); lights.add(x, BAY.mast + 1, z, [1, 0.03, 0.02], 4, 2, 1.6, 0, 0.45);
  }
  // land piers, from the last cable to the point where the road reaches the ground
  for (let u = PIER0; u < H; u += PIER) for (const s of [-1, 1]) { const [x, z] = onBay(s * u, 0), y = wd.heightFast(x, z), d = bayY(u) - G; if (d - y < 1) continue; loft(g, [0, y - 4, s * u, 11.5, 2], [0, d - 1.6, s * u, 11.5, 2], CON); g.box(0, d - 1.6, s * u, 17, 1.6, 2.8, CON); }
  for (let u = -H + 24, i = 0; u < H - 10; u += 36, i++) for (const s of [-1, 1]) { if (Math.abs(Math.abs(u) - BAY.tower) < 7) continue; const y = bayY(u); g.rod([s * 14.75, y, u], [s * 14.75, y + 10.5, u], 0.11, POLE, 5); g.rod([s * 14.75, y + 10.4, u], [s * 12.2, y + 10.9, u], 0.07, POLE, 4); g.box(s * 12, y + 10.75, u, 0.9, 0.16, 0.36, LAMP); const [x, z] = onBay(u, s * 12); lights.add(x, y + 10.6, z, [1, 0.72, 0.42], 0.95); }
  return g;
}
// ten metres of a country bridge, and one of its supports
function beamGeo() { const g = new Geo(), L = 10.3; g.box(0, -0.95, 0, 11, 0.95, L, CON); g.box(0, 0, 0, 9.4, 0.04, L, ASPH); g.box(0, 0.04, 0, 0.14, 0.02, 3.2, LINE); for (const s of [-1, 1]) { g.box(s * 5.25, 0, 0, 0.35, 0.85, L, PALE); g.box(s * 4.5, 0.04, 0, 0.12, 0.02, L, LINE); } return g; }
function pierGeo() { const g = new Geo(); for (const s of [-1, 1]) g.rod([s * 3.1, -9, 0], [s * 3.1, -1.6, 0], 0.55, CON, 8); g.box(0, -1.75, 0, 9.6, 0.82, 1.3, CON); return g; }
export class Bridges {
  constructor(eng, wd, lights) {
    const big = eng.add(new PropSet(eng, bayGeo(wd, lights), 1, { far: 34000 })); big.items.push({ x: BAY.x, y: 0, z: BAY.z, yaw: Math.atan2(BAY.ux, BAY.uz) });
    const beam = eng.add(new PropSet(eng, beamGeo(), 260, { far: 9000 })), pier = eng.add(new PropSet(eng, pierGeo(), 60, { far: 7000 }));
    for (const [x, z, ux, uz, p] of wd.bridges || []) { const yaw = Math.atan2(ux, uz); for (let i = 0; i < 3; i++) { const [a0, y0] = p[i], [a1, y1] = p[i + 1], len = a1 - a0, n = Math.max(1, Math.ceil(len / 10)), k = (y1 - y0) / len; for (let j = 0; j < n; j++) { const a = n === 1 ? (a0 + a1) / 2 : mix(a0 + 5, a1 - 5, j / (n - 1)); beam.items.push({ x: x + ux * a, y: y0 + k * (a - a0), z: z + uz * a, yaw, pitch: -k }); } }
      const span = p[2][0] - p[1][0], m = span > 60 ? 3 : 2; for (let j = 1; j <= m; j++) { const f = j / (m + 1), a = p[1][0] + span * f; pier.items.push({ x: x + ux * a, y: mix(p[1][1], p[2][1], f), z: z + uz * a, yaw }); } }
  }
}
