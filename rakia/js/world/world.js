// World data on the CPU: heights, airports, lakes, towns, roads.
import { fetchBytes, WORLD, H_STEP, H_BASE, clamp } from '../core.js';
const N = 4096;
export class World {
  async load(base, sizes) {
    const [raw, info] = await Promise.all([fetchBytes(base + 'map/height.bin', sizes.height), fetchBytes(base + 'map/world.json', 0)]);
    Object.assign(this, JSON.parse(new TextDecoder().decode(info)));
    const r = await new Promise((ok, bad) => { const w = new Worker(new URL('./heightWorker.js', import.meta.url), { type: 'module' }); w.onmessage = e => { ok(e.data); w.terminate(); }; w.onerror = e => { bad(e); w.terminate(); }; w.postMessage(raw); }).catch(async () => (await import('./heightDecode.js')).decodeHeights(raw));
    this.q = r.q; this.mn = r.mn; this.mx = r.mx;
    for (const a of this.airports) { const h = a.hdg * Math.PI / 180; a.ax = Math.sin(h); a.az = -Math.cos(h); a.px = -a.az; a.pz = a.ax; }
  }
  tex(i, j) { return this.q[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)] * H_STEP + H_BASE; }
  // same Catmull-Rom surface the terrain shader draws
  height(x, z) {
    const fx = (x + WORLD / 2) / 16 - 0.5, fz = (z + WORLD / 2) / 16 - 0.5, ix = Math.floor(fx), iz = Math.floor(fz), u = fx - ix, v = fz - iz;
    const w = t => { const a = t * t, b = a * t; return [-0.5 * b + a - 0.5 * t, 1.5 * b - 2.5 * a + 1, -1.5 * b + 2 * a + 0.5 * t, 0.5 * b - 0.5 * a]; }, wx = w(u), wz = w(v);
    let s = 0; for (let j = 0; j < 4; j++) { let r = 0; for (let i = 0; i < 4; i++) r += wx[i] * this.tex(ix + i - 1, iz + j - 1); s += r * wz[j]; } return s;
  }
  heightFast(x, z) { const fx = (x + WORLD / 2) / 16 - 0.5, fz = (z + WORLD / 2) / 16 - 0.5, i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j; return (this.tex(i, j) * (1 - u) + this.tex(i + 1, j) * u) * (1 - v) + (this.tex(i, j + 1) * (1 - u) + this.tex(i + 1, j + 1) * u) * v; }
  normal(x, z, o, e = 6) { const a = this.height(x + e, z) - this.height(x - e, z), b = this.height(x, z + e) - this.height(x, z - e), l = Math.hypot(a, 2 * e, b); o.x = -a / l; o.y = 2 * e / l; o.z = -b / l; return o; }
  // lake level at a point or -Infinity
  lake(x, z) { for (const l of this.lakes) { const dx = (x / 1000 - l.x), dz = (z / 1000 - l.z); if (Math.abs(dx) < l.rx + 1.5 && Math.abs(dz) < l.rx + 1.5) { if (this.heightFast(x, z) < l.y) return l.y; } } return -Infinity; }
  // highest surface under a point: ground, sea or lake
  surface(x, z) { const h = this.height(x, z), l = h < 1200 ? this.lake(x, z) : -Infinity; const w = Math.max(0, l); return h > w ? { y: h, water: false } : { y: w, water: true }; }
}
