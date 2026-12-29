/* Ecological engine: vegetation, fire, climate, water and animals of the Jerusalem hills.
   One step = one year. Runs in the browser and in node (tools/run_scenarios.js).
   Values marked [E] are taken from a source (see sources in content.js); values marked [A] are assumptions. */
(function (root) {
'use strict';
const T = { OAK:0, DEC:1, PINE:2, CAROB:3, RIP:4, SHRUB:5, BATHA:6, HERB:7, ROCK:8, BUILT:9, ORCH:10, EXOT:11 };
const NT = 12;
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const sig = x => 1 / (1 + Math.exp(-x));
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const b64 = s => { if (typeof Buffer !== 'undefined') return new Uint8Array(Buffer.from(s, 'base64')); const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

function decode(D) {
  if (D._H) return D;
  const d = new Int8Array(b64(D.dh).buffer), H = new Float32Array(D.nx * D.ny);
  for (let j = 0, k = 0; j < D.ny; j++) { let v = D.first[j]; for (let i = 0; i < D.nx; i++, k++) { v += d[k]; H[k] = v / 2; } }
  D._H = H; D._lc = b64(D.lc); D._area = b64(D.area);
  const n = D.gx * D.gy, el = new Float32Array(n), sl = new Float32Array(n), no = new Float32Array(n);
  for (let j = 0; j < D.gy; j++) for (let i = 0; i < D.gx; i++) {
    let s = 0, gx = 0, gy = 0, st = 0;
    for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
      const x = Math.min(i * 4 + a, D.nx - 2), y = Math.min(j * 4 + b, D.ny - 2), k = y * D.nx + x;
      const dx = (H[k + 1] - H[k]) / D.cell, dy = (H[k + D.nx] - H[k]) / D.cell;
      s += H[k]; gx += dx; gy += dy; st += Math.hypot(dx, dy);
    }
    const k = j * D.gx + i; el[k] = s / 16; sl[k] = st / 16;
    no[k] = clamp(gy / 16 * 2.6, -1, 1); // rows run southwards: ground rising to the south faces north
  }
  D._el = el; D._sl = sl; D._no = no; D.km2 = (D.cell * 4) ** 2 / 1e6;
  return D;
}

/* Scenarios. rain = mean at Jerusalem (mm); dT = warming reached by year 75 */
const SCN = {
  natural:  { human:false, rain:540, dT:0, fauna:'full' },
  wet:      { human:false, rain:700, dT:0, fauna:'full' },   // [E] Soreq Cave: 1500-year cycles between ~700 and ~300 mm
  dry:      { human:false, rain:300, dT:0, fauna:'full' },
  vanish:   { human:true,  rain:540, dT:0, fauna:'now' },
  warm:     { human:true,  rain:540, rainEnd:540 * .72, dT:2.5, fauna:'now' }, // [E] CMIP5: -20..-35 %, COSMO-CLM up to ~2.5 C
  rewild:   { human:true,  rain:540, dT:0, fauna:'return' }
};

/* Animals. d = animals per km2 of ideal habitat [A]; hab = [woodland, shrub, open, stream, rock];
   now = population at year 0 when people vanish (0 = not here); arr = year of natural arrival from nearby; ret = founders if brought back */
const FAUNA = [
  { id:'gazelle', kg:22,  d:7,   hab:[.15,.8,1,.4,.2], r:.22, now:900 },
  { id:'fallow',  kg:70,  d:4.5, hab:[1,.6,.35,1,.1],  r:.2,  now:95, src:1 },
  { id:'roe',     kg:20,  d:2,   hab:[1,.5,.15,1,0],   r:.24, now:0, ret:30 },
  { id:'red',     kg:130, d:.7,  hab:[1,.4,.5,1,0],    r:.16, now:0, ret:30 },
  { id:'aurochs', kg:600, d:.12, hab:[.4,.3,1,1.5,0],  r:.1,  now:0 },
  { id:'cattle',  kg:350, d:.5,  hab:[.3,.4,1,1,0],    r:.14, now:300, feral:1 },
  { id:'boar',    kg:65,  d:3.2, hab:[1,.6,.4,1.6,0],  r:.4,  now:900 },
  { id:'hare',    kg:3,   d:9,   hab:[.1,.6,1,.4,.2],  r:.7,  now:2500 },
  { id:'porcupine',kg:14, d:1.4, hab:[.7,1,.7,.8,.8],  r:.25, now:350 },
  { id:'hyrax',   kg:3,   d:7,   hab:[.1,.3,.3,0,2.5], r:.3,  now:3000, rubble:1 },
  // carnivores: K from prey biomass, 90 kg carnivore per 10,000 kg prey [E: Carbone & Gittleman 2002]; share = split between competitors [A]
  { id:'lion',    kg:150, prey:['fallow','red','aurochs','cattle','boar','gazelle'], share:.45, r:.14, now:0, ret:6 },
  { id:'leopard', kg:45,  prey:['gazelle','fallow','roe','boar','porcupine','hyrax'], share:.6, r:.18, now:0, ret:8 },
  { id:'wolf',    kg:25,  prey:['gazelle','fallow','roe','red','cattle','boar','hare'], share:.4, r:.3, now:0, arr:6 },
  { id:'hyena',   kg:30,  prey:['gazelle','fallow','roe','red','aurochs','cattle','boar'], share:.4, r:.16, now:12 },
  { id:'bear',    kg:140, d:.05, hab:[1,.6,.3,1.5,.6], r:.1,  now:0, ret:8 },
  { id:'caracal', kg:13,  prey:['hare','hyrax','gazelle','roe'], share:.35, r:.25, now:0, arr:4 },
  { id:'jungle',  kg:8,   d:1.2, hab:[.05,.05,.1,3,0], r:.35, now:4 },
  { id:'wildcat', kg:4.5, d:.45, hab:[.8,1,.7,1,.6],   r:.35, now:60 },
  { id:'feralcat',kg:4,   d:.12, hab:[.4,.6,.6,1,.6],  r:.3,  now:40000, feral:1, crash:1 },
  { id:'jackal',  kg:9,   d:1.1, hab:[.8,1,.7,1.3,.4], r:.4,  now:1200 },
  { id:'fox',     kg:4.5, d:.8,  hab:[.6,1,1,.8,.6],   r:.4,  now:450 },
  { id:'badger',  kg:9,   d:.5,  hab:[1,.8,.4,1,.2],   r:.2,  now:120 },
  { id:'marten',  kg:1.4, d:.8,  hab:[1,.6,.1,.8,1.2], r:.35, now:200 },
  { id:'mongoose',kg:3,   d:.7,  hab:[.4,.8,.5,2,.3],  r:.4,  now:220 }
];

class World {
  constructor(D, key, seed = 1) {
    this.D = decode(D); this.key = key; this.S = SCN[key]; this.R = rng(seed * 7919 + 13);
    this.n = D.gx * D.gy; this.year = 0; this.browse = 0; this.burned = 0;
    this.c = Array.from({ length: NT }, () => new Float32Array(this.n));
    this.burn = new Uint8Array(this.n).fill(255); // years since last fire
    this.buf = new Float32Array(this.n); this.hist = [];
    this.env(); this.init(); this.initFauna();
    if (!this.S.human) { this.spin = 140; } else this.spin = 0;
    this.climate(); this.record();
  }
  env() {
    const { D, n } = this; this.p0 = new Float32Array(n); this.val = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const x = (k % D.gx) / D.gx, e = D._el[k];
      // rain rises with height and falls east of the watershed (rain shadow) [A, anchored to ~540 mm in Jerusalem]
      this.p0[k] = (.84 + .19 * clamp((e - 250) / 500, 0, 1.2)) * (1 - .22 * clamp((x - .93) / .07));
      const km2 = Math.pow(10, D._area[k] / 45) * .001; // catchment
      this.val[k] = clamp(Math.log10(Math.max(km2, .01) / 3) / 1.8);
    }
  }
  init() {
    const { D, n, c, S } = this, L = D._lc;
    for (let k = 0; k < n; k++) {
      const g = i => L[i * n + k] / 255, e = D._el[k];
      if (S.human) { // [E] ESA WorldCover 2021; the split inside each class is [A]
        const tree = g(0), sh = g(1), gr = g(2), cr = g(3), bu = g(4), ba = g(5);
        c[T.PINE][k] = tree * .48; c[T.EXOT][k] = tree * .06; c[T.OAK][k] = tree * .25 + sh * .16; c[T.CAROB][k] = (tree * .06 + sh * .06) * sig((480 - e) / 50);
        c[T.DEC][k] = tree * .015; c[T.ORCH][k] = tree * .08 + cr * .7; c[T.SHRUB][k] = sh * .4 + tree * .05; c[T.BATHA][k] = sh * .22 + gr * .25;
        c[T.HERB][k] = gr * .6 + cr * .3 + sh * .06; c[T.BUILT][k] = bu; c[T.ROCK][k] = ba * .8;
      } else { c[T.OAK][k] = .35; c[T.DEC][k] = .06; c[T.PINE][k] = .005; c[T.CAROB][k] = .1 * sig((430 - e) / 50); c[T.RIP][k] = .1 * this.val[k]; c[T.SHRUB][k] = .15; c[T.BATHA][k] = .08; c[T.HERB][k] = .15; }
    }
  }
  climate() {
    const S = this.S, R = this.R, f = this.spin ? 0 : clamp(this.year / 75);
    this.dT = S.dT * f; this.meanRain = S.rain + ((S.rainEnd || S.rain) - S.rain) * f;
    // year-to-year variation, CV ~ 0.27 [A]
    const z = Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(6.2832 * R());
    this.rain = this.meanRain * clamp(1 + .27 * z, .38, 1.95);
    // snow: a heavy fall about every 3-4 years [E, popular source]; depth distribution [A], capped near the 1950 / 2013 records
    this.snow = R() < .29 * Math.exp(-.55 * this.dT) * Math.sqrt(this.rain / 540) ? Math.min(85, 6 - 16 * Math.log(R() + 1e-6)) : 0;
    // karst recharge, Goldschmidt & Jacob form R = 0.86 (P - 360)
    this.recharge = Math.max(0, .86 * (this.rain * .97 - 360)); this.aq = this.aq == null ? .86 * Math.max(5, this.meanRain - 360) : this.aq * .8 + this.recharge * .2;
    const pump = S.human && !this.spin ? .75 + .25 * clamp(this.year / 15) : 1; // springs recover when pumping stops [A]
    // [E] survey: about two thirds of the springs flowed; ~90 springs in the strip
    this.springs = Math.round(90 * clamp(.88 * Math.pow(this.aq / 155, .38) * pump, 0, 1));
    this.streamKm = 9 * Math.pow(this.aq / 155, 1.15) * pump; // spring-fed reaches that still run in September [A]
  }
  step() {
    const { D, n, c, S, R } = this, [O, De, P, Ca, Ri, Sh, Ba, He, Ro, Bu, Or, Ex] = c;
    if (this.spin) this.spin--; else this.year++;
    this.climate();
    const mr = this.meanRain, heat = 1 - .045 * this.dT, dr = this.rain / mr, bs = this.browse || 0, t = this.year;
    const seedO = S.human ? .0025 : .004, seedP = S.human ? .003 : .00025, G = D.gx, buf = this.buf; buf.set(O);
    let mO = 0, dry = clamp(1.35 - dr * .5, .5, 1.25) * (1 + .06 * this.dT);
    for (let k = 0; k < n; k++) {
      const sl = D._sl[k], no = D._no[k], e = D._el[k], v = this.val[k];
      const wet = mr * this.p0[k] * (1 + .17 * no * clamp(sl / .35)) * heat * (1.04 - .3 * clamp(sl - .15)) + 130 * v;
      const bu = Bu[k], free = 1 - bu, rock = (.05 + .3 * clamp(sl)) * free;
      const Kw = clamp((wet - 235) / 400, 0, .93) * (free - rock * .5) * (1 - .24 * bs);
      const sC = sig((400 - e) / 45), sD = sig((e - 560) / 60) * clamp((wet - 500) / 170) * (.35 + .65 * sig(no * 4));
      const KO = Kw * (1 - .45 * sC - .4 * sD), gm = clamp((wet - 190) / 430, .05, 1.1) * (1 - .3 * bs);
      const nb = ((k % G ? buf[k - 1] : 0) + (k % G < G - 1 ? buf[k + 1] : 0) + (k >= G ? buf[k - G] : 0) + (k < n - G ? buf[k + G] : 0)) / 4;
      const hard = O[k] + De[k] + Ca[k] + Ri[k], drought = dr < .62 ? (.62 - dr) : 0;
      const grow = (x, r, s, K, occ) => x + r * (x + s) * (K - occ) / Math.max(K, .05);
      // oak also establishes under pine canopy, survival there is highest [E]
      O[k] = clamp(grow(O[k], .13 * gm, seedO + .03 * nb, KO, O[k] + .5 * Math.max(0, hard - Kw)) * (1 - drought * .1), 0, .95);
      De[k] = clamp(grow(De[k], .085 * gm, S.human ? .0008 : .002, Kw * .55 * sD, De[k]) * (1 - drought * .16), 0, .8);
      Ca[k] = clamp(grow(Ca[k], .1 * gm, .002, Kw * .6 * sC, Ca[k]) * (1 - drought * .05), 0, .8);
      const Kr = clamp(v * .42 * clamp(this.aq / 120, .15, 1.3)) * free; Ri[k] = clamp(grow(Ri[k], .16, .002, Kr, Ri[k]), 0, .6);
      const gap = Math.max(0, Kw - hard); P[k] = clamp(P[k] + .2 * gm * (P[k] + seedP) * (gap - P[k]) / Math.max(Kw, .08) * (P[k] < gap ? 1 : .35) - P[k] * (.008 + .02 * hard + drought * .28), 0, .9);
      if (!S.human && P[k] < .012 * clamp(sl * 2)) P[k] = .012 * clamp(sl * 2); // scattered relict pines on steep marl [A]
      Ex[k] = clamp(Ex[k] + .05 * (Ex[k]) * (.05 + .1 * v - Ex[k] - .1 * hard), 0, .2);
      Bu[k] = bu * (1 - (.002 + .013 * clamp(t / 60))); Or[k] *= .968;
      const trees = O[k] + De[k] + Ca[k] + Ri[k] + P[k] + Ex[k] + Or[k];
      const left = Math.max(0, free - rock - trees), Ks = left * clamp((wet - 210) / 330, 0, .72) * (1 - .45 * bs);
      Sh[k] = clamp(grow(Sh[k], .24 * gm, .006, Ks, Sh[k]), 0, left);
      const l2 = Math.max(0, left - Sh[k]), Kb = l2 * .45; Ba[k] = clamp(Ba[k] + .28 * (Ba[k] + .01) * (Kb - Ba[k]) / Math.max(Kb, .05), 0, l2);
      const l3 = Math.max(0, l2 - Ba[k]), hk = clamp((wet - 60) / 260); He[k] = l3 * hk; Ro[k] = Math.max(0, 1 - trees - Sh[k] - Ba[k] - He[k] - Bu[k]);
      if (this.burn[k] < 255) this.burn[k]++;
    }
    this.fire(dry); this.fauna(); if (!this.spin) this.record();
  }
  fire(dry) {
    // lightning only: ~0.45 established ignitions a year over 470 km2 [A - no measured value was found]
    const { D, n, c, R } = this; this.burned = 0; let q = [];
    let ig = 0, l = Math.exp(-.45 * dry); for (let p = R(); p > l; p *= R()) ig++;
    const p = k => dry * (.36 * (c[2][k] + c[11][k]) + .31 * c[5][k] + .27 * c[6][k] + .2 * c[7][k] + .19 * (c[0][k] + c[3][k]) + .11 * c[1][k] + .03 * c[4][k] + .16 * c[10][k]) * (this.burn[k] < 6 ? .15 : 1);
    while (ig--) { const k = R() * n | 0; if (R() < p(k) * 3.2) q.push(k); }
    // weather ends a fire: heavy-tailed size, largest recorded fires here burned ~25 km2 [E]
    const cap = Math.min(70, .5 * Math.pow(R() + 1e-4, -1 / .7)) / D.km2;
    const seen = new Set(q), G = D.gx, hot = 1.25 + .5 * -Math.log(R() + 1e-3); // dry easterly spells make the rare big fires
    for (let head = 0; head < q.length && this.burned < cap;) {
      const k = q[head++]; this.hit(k); this.burned++;
      const x = k % G, y = k / G | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const X = x + a, Y = y + b; if (!(a || b) || X < 0 || Y < 0 || X >= G || Y >= D.gy) continue;
        const m = Y * G + X; if (seen.has(m)) continue;
        const up = clamp((D._el[m] - D._el[k]) / 60, -.5, .8), wind = 1 + .35 * a; // afternoon westerly
        if (R() < p(m) * hot * (1 + up) * wind) { seen.add(m); q.push(m); }
      }
    }
  }
  hit(k) { // broadleaves resprout, pine returns from seed [E]
    const c = this.c; this.burn[k] = 0; const was = c[2][k];
    c[0][k] *= .35; c[1][k] *= .4; c[3][k] *= .4; c[4][k] *= .8; c[5][k] *= .2; c[6][k] *= .15; c[2][k] = was > .02 ? Math.max(.03, was * .1) : was * .3; c[11][k] *= .5; c[10][k] *= .5;
  }
  /* animals */
  initFauna() {
    const f = this.S.fauna; this.N = {};
    for (const a of FAUNA) this.N[a.id] = f === 'full' ? (a.feral ? 0 : 1e-3) : a.now;
    if (f === 'return') for (const a of FAUNA) if (a.ret) this.N[a.id] = a.ret;
    this.fresh = f === 'full'; this.K = {};
  }
  habitat() {
    const { c, n, D } = this, h = [0, 0, 0, 0, 0];
    for (let k = 0; k < n; k++) {
      const w = c[0][k] + c[1][k] + c[2][k] + c[3][k], b = c[9][k];
      const wild = 1 - b; h[0] += w * wild; h[1] += (c[5][k] + c[6][k] * .6) * wild; h[2] += (c[7][k] + c[6][k] * .4 + c[10][k] * .5) * wild; h[3] += c[4][k];
      h[4] += c[8][k] * wild + (this.S.human ? .25 * b * clamp(this.year / 30) : 0);
    }
    return h.map(x => x * D.km2);
  }
  fauna() {
    const h = this.habitat(), N = this.N, S = this.S, R = this.R, prod = clamp(.4 + .6 * this.meanRain / 540, .3, 1.25) * clamp(.75 + .25 * this.rain / this.meanRain, .6, 1.15);
    const apex = clamp(((N.lion || 0) * 150 + (N.leopard || 0) * 45 + (N.wolf || 0) * 25) / 1800);
    let bio = 0;
    for (const a of FAUNA) {
      let K;
      if (a.prey) { let m = 0; for (const p of a.prey) m += (N[p] || 0) * FAUNA.find(f => f.id === p).kg; K = m * .009 * a.share / a.kg; }
      else { K = a.d * prod * a.hab.reduce((s, w, i) => s + w * h[i], 0); if (a.kg > 15 && a.kg < 700 && a.id !== 'bear') K *= 1 - .4 * apex; if (a.id === 'cattle' && N.wolf > 3) K *= .6; if (a.id === 'gazelle' || a.id === 'fox') K *= 1 - .2 * clamp((N.jackal || 0) / 500); }
      this.K[a.id] = K; let x = N[a.id]; if (S.fauna === 'full' && a.feral) { N[a.id] = 0; continue; }
      if (this.fresh) x = a.feral ? 0 : K;
      else if (a.arr && x === 0 && this.year >= a.arr && S.human) x = 3;
      else if (a.crash) x = K + (x - K) * .45;                      // town cats without bins and feeders [A]
      else if (x > 0) x += a.r * x * (1 - x / Math.max(K, .5)) * (x > K * 1.5 ? .5 : 1) + (R() - .5) * .12 * x;
      if (!this.fresh && x < 1.5 && !(a.arr && this.S.human)) x = 0;
      N[a.id] = Math.max(0, x); if (a.kg > 10 && a.d && a.id !== 'bear') bio += x * a.kg;
    }
    this.fresh = this.S.fauna === 'full' && this.spin > 60; this.browse = clamp(bio / (this.D.km2 * this.n) / 700, 0, 1);
  }
  mean() { return this.c.map(a => { let s = 0; for (let k = 0; k < this.n; k++) s += a[k]; return s / this.n; }); }
  record() {
    this.hist.push({ y: this.year, c: this.mean(), N: Object.assign({}, this.N), rain: this.rain, snow: this.snow, springs: this.springs, km: this.streamKm, burned: (this.burned || 0) * this.D.km2, dT: this.dT });
  }
}
const api = { World, SCN, FAUNA, T, NT, decode, clamp, rng };
if (typeof module !== 'undefined') module.exports = api; else root.ENGINE = api;
})(typeof self !== 'undefined' ? self : this);
