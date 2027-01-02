// Lets the game modules run in Node for checks: maps "three" to the local copy and loads the world's heights.
import { registerHooks } from 'node:module'; import { readFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; import zlib from 'node:zlib'; import path from 'node:path';
const R = path.resolve(import.meta.dirname, '../..'); registerHooks({ resolve(s, c, n) { if (s === 'three') return { url: pathToFileURL(R + '/lib/three.module.min.js').href, shortCircuit: true }; if (s.startsWith('three/addons/')) return { url: pathToFileURL(R + '/lib/addons/' + s.slice(13)).href, shortCircuit: true }; return n(s, c); } });
export const js = f => import(pathToFileURL(R + '/js/' + f).href);
export async function world() {
  const { World } = await js('world/world.js'), { LAYOUT } = await js('world/airfields.js'); const wd = new World(); Object.assign(wd, JSON.parse(readFileSync(R + '/data/map/world.json'))); const r = await (await js('world/heightDecode.js')).decodeHeights(readFileSync(R + '/data/map/height.bin')); wd.q = r.q; wd.mn = r.mn; wd.mx = r.mx; (await js('world/grade.js')).grade(wd); wd.fields = {};
  for (const a of wd.airports) { const h = a.hdg * Math.PI / 180; a.ax = Math.sin(h); a.az = -Math.cos(h); a.px = -a.az; a.pz = a.ax; Object.assign(a, LAYOUT[a.id]); const Rw = a.rw; a.at = (s, t, h = 0) => ({ x: a.x + a.ax * s + a.px * t, y: a.y + a.slope * s + h, z: a.z + a.az * s + a.pz * t }); a.end = k => ({ ...a.at(k ? Rw[2] : -Rw[2], Rw[1]), hdg: (a.hdg + (k ? 180 : 0)) % 360, up: a.slope * (k ? -1 : 1) }); wd.fields[a.id] = a; } return wd;
}
