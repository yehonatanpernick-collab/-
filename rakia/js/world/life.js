// Everything that stands or moves in the world, installed in one go.
import { fetchBytes } from '../core.js';
import { Trees } from './trees.js';
import { Buildings, planDistricts } from './city.js';
import { Lights } from './lights.js';
import { Structures } from './structures.js';
import { Traffic } from './traffic.js';
import { Bridges } from './bridges.js';
export async function install(eng, wd, sizes = {}) {
  const D = planDistricts(wd), B = eng.city = new Buildings(eng, wd); B.generate(D); const farm = JSON.parse(new TextDecoder().decode(await fetchBytes('./data/map/farm_houses.json', sizes.farm_houses || 0))); B.farms(farm); const L = eng.lights = new Lights(eng), S = eng.struct = new Structures(eng, wd, B, L); new Bridges(eng, wd, L); for (const b of B.beacons) L.add(b[0], b[1], b[2], [1, 0.03, 0.02], 3, 2, 1.8, 0, 0.5); let sd = 7; const rn = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const hs = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); }, nz = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (hs(i, j) * (1 - u) + hs(i + 1, j) * u) * (1 - v) + (hs(i, j + 1) * (1 - u) + hs(i + 1, j + 1) * u) * v; };
  for (const l of B.lamps) { // arteries burn amber and strong; side streets differ from quarter to quarter, some are nearly dark
    const a = rn(), b = rn(), q = nz(l[0] / 900 + 5, l[2] / 900), n = 0.6 * nz(l[0] / 430, l[2] / 430 + 9) + 0.4 * nz(l[0] / 150 + 3, l[2] / 150), w = Math.max(0, n * 1.7 - 0.35), city = Math.hypot(l[0] + 18800, l[2] - 1000) < 4400;
    if (!city) { /* a village: a lamp here and there, never in rows, with dark gaps between the clusters */ const c = nz(l[0] / 170 + 31, l[2] / 170 + 17); if (a > (l[3] ? 0.5 : 0.2) + 0.25 * c || c < 0.36) continue; L.add(l[0] + (b - 0.5) * 22, l[1] - 2 * b, l[2] + (rn() - 0.5) * 22, [1, 0.66 + 0.2 * b, 0.30 + 0.25 * b], 0.12 + 0.5 * b * b); }
    else if (!l[3] && (q < 0.3 || n < 0.46)) continue; else if (l[3] && n < 0.36) continue; /* parks and sleeping quarters stay dark */
    else if (l[3]) L.add(l[0], l[1], l[2], [1, 0.62 + 0.06 * a, 0.22 + 0.05 * b], 0.34 + 0.4 * a); else if (a > 0.34 - 0.3 * w) L.add(l[0], l[1], l[2], q > 0.45 ? [1, 0.70 + 0.10 * b, 0.32] : [1, 0.92, 0.62 + 0.16 * b], (0.05 + 0.30 * b * b) * (0.2 + 1.3 * w * w)); } L.build(); B.build(); eng.add(B); const T = eng.trees = new Trees(eng, wd); T.setSdf(eng.sdfPx); eng.sdfPx = null; T.addTown(B.trees); await T.load('./data/', sizes); eng.add(T); const R = eng.traffic = new Traffic(eng, wd, L); await R.load(D, S, sizes); if (eng.air) eng.air.extra.push(L); B.px = null; return { city: B, trees: T, lights: L, struct: S, traffic: R };
}
