// Everything that stands or moves in the world, installed in one go.
import { fetchBytes } from '../core.js';
import { Trees } from './trees.js';
import { Buildings, planDistricts } from './city.js';
import { Lights } from './lights.js';
import { Structures } from './structures.js';
import { Traffic } from './traffic.js';
export async function install(eng, wd, sizes = {}) {
  const D = planDistricts(wd), B = eng.city = new Buildings(eng, wd); B.generate(D); const farm = JSON.parse(new TextDecoder().decode(await fetchBytes('./data/map/farm_houses.json', sizes.farm_houses || 0))); B.farms(farm); const L = eng.lights = new Lights(eng), S = eng.struct = new Structures(eng, wd, B, L); for (const b of B.beacons) L.add(b[0], b[1], b[2], [1, 0.03, 0.02], 3, 2, 1.8, 0, 0.5); for (const l of B.lamps) L.add(l[0], l[1], l[2], l[3] ? [1, 0.6, 0.26] : [1, 0.86, 0.66], 0.8); L.build(); B.build(); eng.add(B); const T = eng.trees = new Trees(eng, wd); T.setSdf(eng.sdfPx); eng.sdfPx = null; T.addTown(B.trees); await T.load('./data/', sizes); eng.add(T); const R = eng.traffic = new Traffic(eng, wd, L); await R.load(D, S, sizes); if (eng.air) eng.air.extra.push(L); return { city: B, trees: T, lights: L, struct: S, traffic: R };
}
