// Street graph: lanes, turns and traffic-light timing for AI drivers.
import { U, lerp } from './core.js';
import * as L from './layout.js';
const { GU, GV, NU, NV, hwU, hwV, warp, isMainU, isMainV } = L;
export const nk = (i, j) => i * 20 + j;
export const edges = new Map();
const add = (a, e) => { const k = nk(...a); (edges.get(k) || edges.set(k, []).get(k)).push(e); };
for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { if (i < NU - 1) { add([i, j], { from: [i, j], to: [i + 1, j], d: [1, 0], axis: 1, main: isMainV(j) }); add([i + 1, j], { from: [i + 1, j], to: [i, j], d: [-1, 0], axis: 1, main: isMainV(j) }); } if (j < NV - 1) { add([i, j], { from: [i, j], to: [i, j + 1], d: [0, 1], axis: 0, main: isMainU(i) }); add([i, j + 1], { from: [i, j + 1], to: [i, j], d: [0, -1], axis: 0, main: isMainU(i) }); } }
for (const r of L.roads) { const s = r.a[0] === 0 ? -1 : 1, e = r.b[0] === 0 ? -1 : 1; add(r.a, { from: r.a, to: r.b, d: [s, 0], din: [-e, 0], axis: 1, road: r, main: false }); add(r.b, { from: r.b, to: r.a, d: [e, 0], din: [-s, 0], axis: 1, road: r, rev: true, main: false }); }
const CYC = 25; export const signalState = (i, j, axis) => { const t = (U.uTime.value + (i * 7 + j * 5) % 4 * 6.2 + (axis ? CYC / 2 : 0)) % CYC; return t < 8.8 ? 0 : t < 11.2 ? 1 : 2; }; // 0 green 1 yellow 2 red
export const walkOK = (i, j, axis) => { const t = (U.uTime.value + (i * 7 + j * 5) % 4 * 6.2 + (axis ? CYC / 2 : 0)) % CYC; return t < 6; }; // pedestrians walking along `axis`
const off = (e, lane) => e.main ? (lane ? 5.5 : 1.95) : 2.0;
const margin = (e, node) => (e.axis ? hwU[node[0]] : hwV[node[1]]) + 4.6;
export function lanePoints(e, lane) { // points for the straight part of an edge
  const out = [], o = off(e, lane); if (e.road) { const r = e.road, n = r.pts.length, sl = 15; for (let q = 0; q < n; q += 2) { const k = e.rev ? n - 1 - q : q; if (k < r.from + 3 || k > r.to - 3) continue; const s = e.rev ? 1 : -1; let c = 0; const a = r.pts[Math.max(0, k - 5)], b = r.pts[k], d = r.pts[Math.min(n - 1, k + 5)]; const a1 = Math.atan2(b[1] - a[1], b[0] - a[0]), a2 = Math.atan2(d[1] - b[1], d[0] - b[0]); c = Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1))) / 20; out.push({ x: b[0] - r.nx[k] * 1.9 * s, z: b[1] - r.nz[k] * 1.9 * s, sl: Math.min(sl, Math.sqrt(3.6 / Math.max(c, .012))) }); } return out; }
  const [i, j] = e.from, [p, q] = e.to, m0 = margin(e, e.from), m1 = margin(e, e.to), u0 = GU[i] + e.d[0] * m0 - e.d[1] * o, v0 = GV[j] + e.d[1] * m0 + e.d[0] * o, u1 = GU[p] - e.d[0] * m1 - e.d[1] * o, v1 = GV[q] - e.d[1] * m1 + e.d[0] * o, n = Math.max(2, Math.ceil(Math.hypot(u1 - u0, v1 - v0) / 9)); for (let k = 0; k <= n; k++) { const [x, z] = warp(lerp(u0, u1, k / n), lerp(v0, v1, k / n)); out.push({ x, z, sl: e.main ? 14.5 : 11.5 }); } return out;
}
export function turnPoints(a, b, da, db, slow) { const l = Math.hypot(b.x - a.x, b.z - a.z), k = l * .42, out = []; const n = Math.max(3, Math.ceil(l / 3.2)); for (let q = 1; q < n; q++) { const t = q / n, s = 1 - t; const f = (p0, p1, p2, p3) => s * s * s * p0 + 3 * s * s * t * p1 + 3 * s * t * t * p2 + t * t * t * p3; out.push({ x: f(a.x, a.x + da[0] * k, b.x - db[0] * k, b.x), z: f(a.z, a.z + da[1] * k, b.z - db[1] * k, b.z), sl: slow }); } return out; }
export const turnOf = (e, n) => { const a = e.din || e.d, b = n.d, c = a[0] * b[1] - a[1] * b[0], dt = a[0] * b[0] + a[1] * b[1]; return dt < -.5 ? 3 : c > .5 ? 1 : c < -.5 ? 2 : 0; }; // 0 straight 1 right 2 left 3 back
export function nextEdges(e) { return edges.get(nk(...e.to)).filter(n => turnOf(e, n) !== 3); }
