// Everything that stands or moves in the world, installed in one go.
import { fetchBytes } from '../core.js';
import { Trees } from './trees.js';
import { Buildings, planDistricts } from './city.js';
import { Lights } from './lights.js';
import { Structures } from './structures.js';
import { Traffic } from './traffic.js';
export async function install(eng, wd, sizes = {}) {
  const D = planDistricts(wd), B = eng.city = new Buildings(eng, wd); B.generate(D); const farm = JSON.parse(new TextDecoder().decode(await fetchBytes('./data/map/farm_houses.json', sizes.farm_houses || 0))); B.farms(farm); const L = eng.lights = new Lights(eng), S = eng.struct = new Structures(eng, wd, B, L); for (const b of B.beacons) L.add(b[0], b[1], b[2], [1, 0.03, 0.02], 3, 2, 1.8, 0, 0.5); let sd = 7; const rn = () => (sd = (sd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const l of B.lamps) { const a = rn(), b = rn(), q = Math.sin(l[0] * 0.0021 + 1.3) * Math.sin(l[2] * 0.0017 + 0.4); /* whole quarters lean amber or white */ if (l[3]) L.add(l[0], l[1], l[2], [1, 0.62 + 0.06 * a, 0.22 + 0.05 * b], 0.78 + 0.35 * a); else if (a > 0.13) L.add(l[0], l[1], l[2], q > 0.12 ? [1, 0.72 + 0.08 * b, 0.34] : [1, 0.92, 0.62 + 0.14 * b], 0.16 + 0.34 * b * b); } L.build(); B.build(); eng.add(B); const T = eng.trees = new Trees(eng, wd); T.setSdf(eng.sdfPx); eng.sdfPx = null; T.addTown(B.trees); await T.load('./data/', sizes); eng.add(T); const R = eng.traffic = new Traffic(eng, wd, L); await R.load(D, S, sizes); if (eng.air) eng.air.extra.push(L); return { city: B, trees: T, lights: L, struct: S, traffic: R };
}
