// Earthworks, run once on the decoded heights: a level bed under every runway and open air on both approaches.
// The ground is only cut down along the approaches; the bed under a runway is cut or filled to the runway's own slope.
import { LAYOUT } from './airfields.js';
import { WORLD, H_STEP, H_BASE } from '../core.js';
const N = 4096, L = 512, CELL = WORLD / N;
const GLIDE = Math.tan(2 * Math.PI / 180), WALL = 0.7, REACH = 6000;
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export function grade(wd) {
  const q = wd.q;
  for (const a of wd.airports) {
    const h = a.hdg * Math.PI / 180, ax = Math.sin(h), az = -Math.cos(h), half = a.len / 2, side = a.wid / 2, tc = LAYOUT[a.id].rw[1];
    // bounds of everything this field can touch
    const R = half + REACH, W = Math.max(side, 70 + REACH * 0.1) + 900;
    const ex = Math.abs(ax) * R + Math.abs(az) * W, ez = Math.abs(az) * R + Math.abs(ax) * W;
    const i0 = Math.max(0, Math.floor((a.x - ex + WORLD / 2) / CELL)), i1 = Math.min(N - 1, Math.ceil((a.x + ex + WORLD / 2) / CELL));
    const j0 = Math.max(0, Math.floor((a.z - ez + WORLD / 2) / CELL)), j1 = Math.min(N - 1, Math.ceil((a.z + ez + WORLD / 2) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = (i + 0.5) * CELL - WORLD / 2 - a.x, z = (j + 0.5) * CELL - WORLD / 2 - a.z, s = x * ax + z * az, t = -x * az + z * ax;
      const d = Math.abs(s) - half; if (d > REACH) continue;
      const k = j * N + i, old = q[k] * H_STEP + H_BASE; let y = old;
      // approach: nothing above a 2 degree surface from the end of the bed, with valley walls beside it
      if (d > -40) {
        const end = a.y + a.slope * Math.sign(s) * half, off = Math.max(0, Math.abs(t - tc) - (70 + Math.max(0, d) * 0.1));
        const ceil = end - 2 + Math.max(0, d) * GLIDE + off * WALL;
        if (y > ceil - 25) y = Math.max(smin(y, ceil, 25), Math.min(old, 1));
      }
      // the bed itself
      const out = Math.hypot(Math.max(0, d), Math.max(0, Math.abs(t) - side));
      const bed = a.y + a.slope * Math.max(-half, Math.min(half, s)), blend = Math.max(90, Math.abs(bed - y) * 1.5);
      if (out < blend) y += (bed - y) * (1 - smooth(out / blend));
      if (y !== old) q[k] = Math.round((y - H_BASE) / H_STEP);
    }
    // the culling bounds of the leaves that changed
    for (let j = j0 >> 3; j <= j1 >> 3; j++) for (let i = i0 >> 3; i <= i1 >> 3; i++) {
      let lo = 65535, hi = 0;
      for (let v = 0; v < 9; v++) for (let u = 0; u < 9; u++) { const e = q[Math.min(j * 8 + v, N - 1) * N + Math.min(i * 8 + u, N - 1)]; if (e < lo) lo = e; if (e > hi) hi = e; }
      wd.mn[j * L + i] = lo; wd.mx[j * L + i] = hi;
    }
  }
}

// The baked control map marks paved, treeless ground (blue of the third picture) where the fields were first laid out.
// The mountain strips have moved since, so the mark moves with them. px: RGBA pixels of that picture, n x n.
const OLD = [[12700, -10900, 128, 1250, 190], [760, -13480, 127, 820, 110]];
export function markFlats(wd, px, n) {
  const cell = WORLD / n;
  const rect = (cx, cz, hdg, len, wid, v) => {
    const h = hdg * Math.PI / 180, ax = Math.sin(h), az = -Math.cos(h), R = Math.hypot(len, wid) / 2 + cell;
    for (let j = Math.floor((cz - R + WORLD / 2) / cell); j <= (cz + R + WORLD / 2) / cell; j++) for (let i = Math.floor((cx - R + WORLD / 2) / cell); i <= (cx + R + WORLD / 2) / cell; i++) {
      const x = (i + 0.5) * cell - WORLD / 2 - cx, z = (j + 0.5) * cell - WORLD / 2 - cz;
      if (Math.abs(x * ax + z * az) <= len / 2 && Math.abs(-x * az + z * ax) <= wid / 2) px[(j * n + i) * 4 + 2] = v;
    }
  };
  for (const o of OLD) rect(o[0], o[1], o[2], o[3] + 120, o[4] + 120, 0);
  for (const a of wd.airports) if (a.id === 'alpine' || a.id === 'fjord') rect(a.x, a.z, a.hdg, a.len, a.wid + 30, 255);
}
