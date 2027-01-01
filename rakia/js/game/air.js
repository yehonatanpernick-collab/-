// What the flight model flies through: ground, water, decks, wind, turbulence and obstacles.
import { clamp, sat, smooth } from '../core.js';
import { onPavement } from '../world/airfields.js';
const noise = (t, s) => Math.sin(t * 1.0 + s * 1.7) * 0.5 + Math.sin(t * 2.31 + s * 3.1) * 0.3 + Math.sin(t * 4.77 + s * 5.3) * 0.2;
export class Air {
  constructor(wd) { this.wd = wd; this.decks = []; this.solids = null; this.w = [0, 0, 0]; this.base = [0, 0]; this.gust = 0; this.therm = 0; this.storm = 0; this.o = { x: 0, y: 1, z: 0 }; wd.surfaceY = (x, z) => this.surface(x, z).y; }
  // wind: direction it blows FROM (deg), speed m/s, gust 0..1
  setWind(from, speed, gust = 0.2, storm = 0) { const a = from * Math.PI / 180; this.from = from; this.speed = speed; this.base = [-Math.sin(a) * speed, Math.cos(a) * speed]; this.gust = gust; this.storm = storm; }
  surface(x, z) {
    for (const d of this.decks) { const dx = x - d.x, dz = z - d.z; if (Math.abs(dx) > d.r || Math.abs(dz) > d.r) continue; const s = dx * d.ax + dz * d.az, t = -dx * d.az + dz * d.ax; if (Math.abs(s - d.s0) < d.hl && Math.abs(t - d.t0) < d.hw) return { y: d.y, water: false, soft: false, deck: d }; }
    const s = this.wd.surface(x, z); s.soft = !s.water && !onPavement(this.wd, x, z); return s;
  }
  normal(x, z, o) { const s = this.surface(x, z); if (s.deck) { o.x = 0; o.y = 1; o.z = 0; return o; } return this.wd.normal(x, z, o); }
  wind(P, t, agl) {
    const k = smooth(-5, 260, agl) * 0.65 + 0.35, [bx, bz] = this.base, g = this.gust * (0.6 + this.speed * 0.14) + this.storm * 4, x = P[0] * 0.0021, z = P[2] * 0.0021; this.w[0] = bx * k + g * noise(t * 0.55 + x, 1 + z); this.w[2] = bz * k + g * noise(t * 0.5 + z, 7 + x);
    let up = g * 0.55 * noise(t * 0.9 + x * 2, 13 + z * 2) * smooth(4, 80, agl); // ridge lift: the wind follows the slope
    if (this.speed > 1 && agl < 900 && agl > 15) { const e = 150, gx = (this.wd.heightFast(P[0] + e, P[2]) - this.wd.heightFast(P[0] - e, P[2])) / (2 * e), gz = (this.wd.heightFast(P[0], P[2] + e) - this.wd.heightFast(P[0], P[2] - e)) / (2 * e); up += clamp((bx * gx + bz * gz) * 0.75, -3.5, 5) * smooth(900, 80, agl); }
    this.w[1] = up; return this.w;
  }
  hit(P, r, f) { return this.solids ? this.solids(P, r, f) : null; }
}
