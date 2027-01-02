// Graphics presets. 'auto' starts from a guess and then follows the measured frame time.
export const PRESETS = {
  low: { name: 'נמוך', sdf: 2048, tex: 512, scale: 0.66, mp: 1.25, grid: 16, lodRange: 560, aniso: 2, terrShadow: 1024, cloud: { div: 4, steps: 30, light: 3, shaft: 6 }, shadow: 1024, casc: 1, trees: 0.35, treeDist: 2600, bld: 0.6, ocean: 128, oceanC: 2, meso: 512, micro: 512, scan: 512, farm: 2, env: 32, msaa: 2, refl: 0, grass: 0 },
  med: { name: 'בינוני', sdf: 2048, tex: 512, scale: 0.68, mp: 2.25, grid: 24, lodRange: 720, aniso: 4, terrShadow: 1024, cloud: { div: 2, steps: 36, light: 3, shaft: 8 }, shadow: 1536, casc: 2, trees: 0.65, treeDist: 4200, bld: 1, ocean: 128, oceanC: 3, meso: 1024, micro: 512, scan: 1024, farm: 2, env: 64, msaa: 4, refl: 1, grass: 1 },
  high: { name: 'גבוה', scale: 0.85, mp: 3.3, grid: 32, lodRange: 860, aniso: 8, terrShadow: 2048, cloud: { div: 2, steps: 60, light: 5, shaft: 12 }, shadow: 2048, casc: 3, trees: 1, treeDist: 6200, bld: 1, ocean: 256, oceanC: 3, meso: 1024, micro: 1024, scan: 1024, farm: 4, env: 128, msaa: 4, refl: 1, grass: 1 },
  ultra: { name: 'אולטרה', scale: 1, mp: 8.3, grid: 32, lodRange: 1150, aniso: 16, terrShadow: 2048, cloud: { div: 2, steps: 88, light: 6, shaft: 18 }, shadow: 3072, casc: 3, trees: 1.4, treeDist: 8200, bld: 1, ocean: 256, oceanC: 3, meso: 1024, micro: 1024, scan: 1024, farm: 4, env: 128, msaa: 4, refl: 1, grass: 1 },
};
// First guess from the kind of device and the name of its graphics chip; afterwards the measured frame time decides.
export function guess(gpu = '') {
  const touch = matchMedia('(pointer:coarse)').matches, g = gpu.toLowerCase(), apple = /iphone|ipad|macintosh/i.test(navigator.userAgent); if (/swiftshader|llvmpipe|software|basic render/.test(g)) return 'low';
  if (touch) return apple || /adreno \(tm\) [78]\d\d|mali-g7[1-9]\d|immortalis|xclipse|apple/.test(g) ? 'med' : 'low'; return /intel/.test(g) && !/arc/.test(g) ? 'med' : 'high';
}
// Keeps the picture smooth: follows the measured frame time and settles on the sharpest picture the device can hold.
// The first aim is 60 a second. When even the smallest acceptable picture cannot hold that, a steady 30 at full sharpness is nicer than one
// that stumbles between the two, so every second refresh of the screen is left out. A phone in power saving ends up there as well.
const LOW = 0.45, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export class Pace {
  constructor(eng, heavy) { this.e = eng; this.heavy = heavy; this.buf = []; this.drop = 40; this.half = 0; this.lite = 0; this.up = 0; this.need = 6; this.undo = null; this.since = 0; this.idle = 0; this.need60 = 20; this.s30 = 0; this.left = 0; this.calm = 0; this.bad = 0; }
  skip(ms) { if (this.half !== 1 || ms >= 26) return false; this.left++; return true; } // is this refresh one to leave out?
  settle(n = 30) { this.buf.length = 0; this.drop = Math.max(this.drop, n); } // a new scene: what was measured says nothing about it
  scale(s) { this.e.setScale(s); this.drop = 10; }
  light(n) { this.lite = n; this.e.lite(n); this.drop = 10; }
  raise(undo, go) { this.up = this.since = 0; this.need = Math.max(3, this.need * 0.7); this.undo = undo; go(); }
  feed(dt, n = 45) {
    if (this.drop > 0) { this.drop--; return; } const b = this.buf; b.push(dt); if (b.length < n) return; n = b.length;
    b.sort((x, y) => x - y); const cut = Math.floor(n * 0.05); let m = 0; for (let i = cut; i < n - cut; i++) m += b[i]; m /= n - 2 * cut; b.length = 0; // a mean without the odd hitch; a median would call one late picture in three smooth
    const e = this.e, lim = e.q.scale, s = e.scale, goal = this.half ? 1 / 30 : 1 / 60, floor = this.half ? LOW : Math.max(LOW, lim * 0.84), free = this.left > n * 0.4; this.left = 0; this.since++; if (this.since > 30) this.undo = null;
    if (m > goal + 0.0012) { // late
      const long = this.calm > 3; this.up = this.idle = this.calm = 0; if (this.undo) { const u = this.undo; this.undo = null; this.need = Math.min(80, this.need * 3); return u(); } // the last step up was one too many: back, and wait longer before the next
      if (s > floor + 0.005 && (this.half || m < goal * 2.05)) { const t = s * clamp(Math.sqrt(goal / m) * 0.97, long ? 0.9 : 0.7, 0.96); return this.scale(t < floor * 1.06 ? floor : t); }
      if (!this.half) { if (!this.lite && m < 1 / 46) return this.light(1); this.half = 1; if (this.lite) this.light(0); return this.scale(this.s30 || lim); }
      if (this.lite < 2) return this.light(this.lite + 1); if (m > 1 / 25 && ++this.bad === 4) this.heavy(); return;
    }
    this.calm++; if (m > goal + 0.0004) { this.up = 0; return; } if (this.half) this.s30 = s;
    if (s < lim - 0.01) { if (++this.up >= this.need) this.raise(() => this.scale(s), () => this.scale(Math.min(lim, s * 1.08))); return; }
    if (this.lite) { const l = this.lite; if (++this.up >= this.need) this.raise(() => this.light(l), () => this.light(l - 1)); return; }
    if (this.half && free && ++this.idle >= this.need60) { this.idle = 0; this.need60 = Math.min(1500, this.need60 * 4); this.half = 0; this.scale(Math.max(LOW, lim * 0.84)); } // the screen runs faster than we draw and all is calm: one look at 60
  }
}
