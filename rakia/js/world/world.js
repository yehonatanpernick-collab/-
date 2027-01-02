// World data on the CPU: heights, airports, lakes, towns, roads.
import { fetchBytes, WORLD, H_STEP, H_BASE, clamp } from '../core.js';
import { grade } from './grade.js';
const N = 4096;
export class World {
  async load(base, sizes) {
    const [raw, info] = await Promise.all([fetchBytes(base + 'map/height.bin', sizes.height), fetchBytes(base + 'map/world.json', 0)]);
    Object.assign(this, JSON.parse(new TextDecoder().decode(info)));
    const r = await new Promise((ok, bad) => { const w = new Worker(new URL('./heightWorker.js', import.meta.url), { type: 'module' }); w.onmessage = e => { ok(e.data); w.terminate(); }; w.onerror = e => { bad(e); w.terminate(); }; w.postMessage(raw); }).catch(async () => (await import('./heightDecode.js')).decodeHeights(raw));
    this.q = r.q; this.mn = r.mn; this.mx = r.mx;
    grade(this);
    this.fill();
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
  // The real outline of every lake: ground below its level that is joined to its middle. Valleys beside a lake can lie lower than its water and must stay dry.
  fill() {
    const st = 32; for (const l of this.lakes) {
      const R = Math.ceil((Math.max(l.rx, l.rz) * 1.35 + 0.4) * 1000 / 512) * 512, n = 2 * R / st, x0 = l.x * 1000 - R, z0 = l.z * 1000 - R, low = (i, j) => this.heightFast(x0 + (i + 0.5) * st, z0 + (j + 0.5) * st) < l.y, m = new Uint8Array(n * n), q = [(n >> 1) * n + (n >> 1)]; m[q[0]] = 1;
      while (q.length) { const k = q.pop(), i = k % n, j = (k / n) | 0; for (const [I, J] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const t = J * n + I; if (I >= 0 && J >= 0 && I < n && J < n && !m[t] && low(I, J)) { m[t] = 1; q.push(t); } } }
      const d = m.slice(); for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) if (m[j * n + i]) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) d[(j + b) * n + i + a] = 1; // the shore runs through the cell beside the last wet one
      l.g = { x0, z0, n, st, m: d, low };
    }
  }
  inLake(l, x, z) { const g = l.g || (this.fill(), l.g), i = Math.floor((x - g.x0) / g.st), j = Math.floor((z - g.z0) / g.st); return i >= 0 && j >= 0 && i < g.n && j < g.n && g.m[j * g.n + i] === 1; }
  // squares of water that cover a lake and touch no lower valley behind its shore: [x, z, size, level]
  lakeTiles(l) {
    const g = l.g, out = [], walk = (i, j, s) => { let wet = 0, bad = 0; for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) { if (g.m[(j + b) * g.n + i + a]) wet++; else if (g.low(i + a, j + b)) bad++; } if (!wet) return; if (!bad || s === 1) { out.push([g.x0 + i * g.st, g.z0 + j * g.st, s * g.st, l.y]); return; } const h = s / 2; walk(i, j, h); walk(i + h, j, h); walk(i, j + h, h); walk(i + h, j + h, h); };
    for (let j = 0; j < g.n; j += 16) for (let i = 0; i < g.n; i += 16) walk(i, j, 16); return out;
  }
  // lake level at a point or -Infinity
  lake(x, z) { for (const l of this.lakes) if (this.inLake(l, x, z) && this.heightFast(x, z) < l.y) return l.y; return -Infinity; }
  // highest surface under a point: ground, sea or lake
  surface(x, z) { const h = this.height(x, z), l = h < 1200 ? this.lake(x, z) : -Infinity; const w = Math.max(0, l); return h > w ? { y: h, water: false } : { y: w, water: true }; }
}
