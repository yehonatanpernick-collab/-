// Paints one kind of sunset at one place and day: cloud amount per layer from the forecast, the sun's real track, and which
// clouds sunlight can still reach. The colour of lit cloud follows the kind; the shapes of the clouds are noise.
(function (g) {
'use strict';
const W = 420, H = 300, HZ = 0.74, TOP = 30, SPAN = 62, RAD = Math.PI / 180;   // horizon row, degrees of sky up / across
const yH = Math.round(H * HZ), clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ramp = (st, x) => { if (x <= st[0][0]) return st[0][1]; for (let i = 1; i < st.length; i++) if (x <= st[i][0]) return mix(st[i - 1][1], st[i][1], (x - st[i - 1][0]) / (st[i][0] - st[i - 1][0])); return st[st.length - 1][1]; };

const hash = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function noise(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  const p = hash(i, j, s), q = hash(i + 1, j, s), r = hash(i, j + 1, s), t = hash(i + 1, j + 1, s);
  return p + (q - p) * u + (r - p) * v + (p - q - r + t) * u * v;
}
const fbm = (x, y, s, o) => { let v = 0, a = .5, n = 0; for (let k = 0; k < o; k++) { v += a * noise(x, y, s + k); n += a; a *= .5; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; } return v / n; };

// Height (km), depression at which it falls into shadow, shape.
const LAYERS = [
  { k: 'high', h: 9, crit: 3.04, soft: .30, body: .82, shape: (x, y, s) => { const w = fbm(x / 26, y / 26, s, 3) * 3; return .62 * fbm(x / 16 + w, y / 5 + x / 34 + w * .6, s + 9, 5) + .38 * fbm(x / 60, y / 40, s + 20, 2); } },
  { k: 'mid', h: 4, crit: 2.03, soft: .16, body: .94, shape: (x, y, s) => .6 * fbm(x / 3.4, y / 2.1, s, 4) + .4 * fbm(x / 22, y / 15, s + 5, 3) },
  { k: 'low', h: 1.3, crit: 1.16, soft: .13, body: .97, shape: (x, y, s) => .55 * fbm(x / 2.6, y / 2.2, s, 5) + .45 * fbm(x / 9, y / 9, s + 5, 2) },
];

// The clouds to paint. The expected kind gets the forecast's own (few enough for a clear one, some for a coloured one);
// any other kind gets what it would take to see it.
function clouds(d, kind, expected) {
  const has = (h, m) => ({ high: Math.max(d.high, h), mid: Math.max(d.mid, m), low: Math.min(d.low, .4) });
  if (kind === 6) return expected ? { high: Math.min(d.high, .12), mid: Math.min(d.mid, .05), low: Math.min(d.low, .06) } : { high: Math.min(d.high, .1), mid: Math.min(d.mid, .03), low: Math.min(d.low, .04) };
  if (kind === 7) return expected ? d : { high: d.high, mid: Math.max(d.mid, .8), low: Math.max(d.low, .6) };
  return expected ? has(.12, 0) : has(...[[.6, .2], [.45, .2], [.3, .3], [.3, .15], [.35, .1], [.2, .15]][kind]);
}
function prepare(site, d, horizonAt, kind, expected) {
  const amount = clouds(d, kind, expected);
  const seed = [...(site.id + d.date)].reduce((a, c) => Math.imul(a, 31) + c.charCodeAt(0) | 0, 7) & 65535;
  const layers = LAYERS.map((L, li) => {
    const amt = clamp(amount[L.k]); if (amt < .02) return null;
    const n = new Float32Array(W * yH), far = new Float32Array(yH), some = [];
    for (let y = 0; y < yH; y++) {
      const el = (yH - y) / yH * TOP, dist = L.h / Math.tan((el + 1.6) * RAD); far[y] = dist;
      for (let x = 0; x < W; x++) {
        const az = (x / W - .5) * SPAN * RAD, v = L.shape(Math.tan(az) * dist, dist, seed + li * 97);
        n[y * W + x] = v; if ((x * 7 + y * 13) % 41 === 0) some.push(v);
      }
    }
    some.sort((a, b) => a - b);                                // threshold that covers exactly the forecast share
    const th = some[Math.min(some.length - 1, Math.floor((1 - amt) * some.length))], den = new Float32Array(W * yH);
    for (let y = 0; y < yH; y++) { const blur = smooth(60, 260, far[y]) * .75; for (let x = 0; x < W; x++) { const i = y * W + x, c = smooth(th - L.soft * .45, th + L.soft * .75, n[i]); den[i] = c + (amt * .8 - c) * blur; } }
    return { ...L, den, far };
  });
  const ground = Array.from({ length: W }, (_, x) => { const az = d.az + (x / W - .5) * SPAN; return yH - (site.kind === 'יישוב' ? 0 : Math.max(-.2, horizonAt(site, az))) * yH / TOP; });
  // How much of the colour gets to the clouds: all of it, unless the kind painted is the grey one.
  return { kind, layers, ground, seed, sea: d.sea, az: d.az, reach: kind === 7 ? .1 : kind === 6 ? .85 : clamp(.62 + .5 * d.light), haze: d.aod == null ? .1 : clamp(d.aod) };
}

// Colour of lit cloud as the sun sinks, and the glow at the horizon, for every hue.
const RED = [[-1, [255, 236, 205]], [.4, [255, 206, 140]], [1.1, [255, 150, 82]], [1.8, [255, 92, 52]], [2.5, [236, 48, 42]], [3.1, [176, 34, 52]]];
const ORANGE = [[-1, [255, 238, 208]], [.4, [255, 210, 138]], [1.1, [255, 172, 84]], [1.8, [255, 140, 58]], [2.5, [240, 108, 52]], [3.1, [176, 72, 60]]];
const PINK = [[-1, [255, 240, 224]], [.4, [255, 220, 200]], [1.1, [255, 186, 184]], [1.8, [252, 148, 178]], [2.5, [234, 118, 168]], [3.1, [164, 84, 140]]];
const GOLD = [[-1, [255, 242, 220]], [.4, [255, 222, 164]], [1.1, [255, 200, 118]], [1.8, [250, 180, 92]], [2.5, [222, 148, 86]], [3.1, [156, 106, 92]]];
// For each kind: clouds near the horizon, clouds high up, tint of the horizon and how strong it is.
const LOOK = [
  [RED, RED, [255, 104, 62], .45], [ORANGE, PINK, [255, 140, 74], .4], [GOLD, ORANGE, [255, 170, 74], .4], [GOLD, PINK, [255, 186, 112], .4],
  [PINK, PINK, [250, 146, 150], .5], [GOLD, GOLD, [255, 196, 92], .5], [GOLD, PINK, [255, 172, 74], .35], [GOLD, GOLD, [112, 112, 124], .8],
];
const SHADE = [[-1, [150, 152, 166]], [1, [112, 106, 124]], [3, [62, 60, 78]], [6, [30, 32, 46]]];
function paint(canvas, P, sun) {                               // sun = {alt, az}, true altitude in degrees
  const [near, top, tint, dye] = LOOK[P.kind], gloom = P.kind === 7 ? .62 : 0;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d'), im = ctx.createImageData(W, H), px = im.data, dep = -sun.alt, dusk = clamp(dep / 7);
  const zen = ramp([[-2, [72, 116, 152]], [1, [50, 82, 118]], [4, [24, 40, 70]], [7, [10, 16, 32]]], dep);
  const mid = mix(ramp([[-2, [196, 190, 176]], [1, [190, 150, 128]], [3, [118, 88, 104]], [7, [28, 30, 52]]], dep), [92, 94, 108], gloom * (1 - dusk * .6));
  const low = mix(ramp([[-2, [255, 220, 160]], [.8, [255, 176, 96]], [2.5, [246, 122, 66]], [5, [170, 70, 58]], [8, [56, 34, 48]]], dep), tint, dye * smooth(-2.5, .8, dep) * (1 - dusk * .8));
  const shade = ramp(SHADE, dep), sx = ((sun.az - P.az + 540) % 360 - 180) / SPAN * W + W / 2, sy = yH - (sun.alt + (sun.alt < 1 ? .5 : .2)) / TOP * yH;
  for (let y = 0; y < yH; y++) {
    const e = (yH - y) / yH, rowA = e < .32 ? mix(low, mid, smooth(0, .32, e)) : mix(mid, zen, smooth(.32, 1, e));
    const lit = P.layers.map(L => {
      if (!L) return null;
      const here = dep - L.far[y] / 111;                       // cloud farther toward the sun sees it higher
      const on = 1 - smooth(L.crit - .75, L.crit + .35, here), x = dep * (L.k === 'low' ? .75 : 1) * .92 + (L.k === 'mid' ? .5 : 0), c = mix(ramp(near, x), ramp(top, x), smooth(.12, .5, e));
      return mix(shade, c, on * (dep < -.3 ? 1 : P.reach) * (L.k === 'low' ? .42 : 1));
    });
    for (let x = 0; x < W; x++) {
      const i = y * W + x, dx = (x - sx) / W, glow = Math.exp(-(dx * dx * 9 + (e * e) * 13)) * (1 - dusk) * (.55 - gloom * .6);
      let r = rowA[0], gg = rowA[1], b = rowA[2];
      r += (255 - r) * glow; gg += (168 - gg) * glow; b += (92 - b) * glow;
      for (let k = 0; k < 3; k++) {
        const L = P.layers[k]; if (!L) continue;
        const a0 = L.den[i]; if (a0 < .01) continue;
        const a = a0 * L.body, c = lit[k], core = 1 - .26 * smooth(.55, 1, a0) + glow * .35;
        r += (c[0] * core - r) * a; gg += (c[1] * core - gg) * a; b += (c[2] * core - b) * a;
      }
      const hz = P.haze * .5 * Math.exp(-e * 7); r += (190 - r) * hz; gg += (142 - gg) * hz; b += (112 - b) * hz;
      const o = i * 4; px[o] = r; px[o + 1] = gg; px[o + 2] = b; px[o + 3] = 255;
    }
  }
  if (sy < yH + 8) {                                           // the disc, veiled by whatever cloud is in front
    const R = 5.2; for (let y = Math.max(0, sy - R - 1 | 0); y < Math.min(yH, sy + R + 1); y++) for (let x = Math.max(0, sx - R - 1 | 0); x < Math.min(W, sx + R + 1); x++) {
      const q = Math.hypot(x - sx, (y - sy)), i = y * W + x, veil = P.layers.reduce((v, L, k) => L ? v * (1 - L.den[i] * [.3, .8, .95][k]) : v, 1 - gloom), a = clamp(R + .5 - q) * veil, o = i * 4;
      px[o] += (255 - px[o]) * a; px[o + 1] += (226 - px[o + 1]) * a; px[o + 2] += (168 - px[o + 2]) * a;
    }
  }
  const dark = 1 - dusk * .5;
  for (let y = yH - 60; y < H; y++) for (let x = 0; x < W; x++) {
    const cover = clamp(y + 1 - P.ground[x]); if (!cover) continue;
    const o = (y * W + x) * 4, t = (y - yH) / (H - yH);
    if (P.sea && y >= yH) {                                    // open sea mirrors the sky above it
      const wob = (noise(x / (5 + t * 26), y / (1.1 + t * 1.6), P.seed) - .5) * (6 + t * 60), ry = clamp(yH - 2 - (y - yH) * 2.3 + wob * .6, 0, yH - 1) | 0, rx = clamp(x + wob, 0, W - 1) | 0, s = (ry * W + rx) * 4;
      const f = (.72 - t * .4) * dark; px[o] = px[s] * f + 5; px[o + 1] = px[s + 1] * f + 8; px[o + 2] = px[s + 2] * f + 14;
    } else { const f = 1 - smooth(0, .5, (y - P.ground[x]) / 60) * .6, m = noise(x / 9, y / 4, P.seed) * 6; px[o] += (30 * f * dark + m - px[o]) * cover; px[o + 1] += (21 * f * dark + m * .8 - px[o + 1]) * cover; px[o + 2] += (27 * f * dark + m - px[o + 2]) * cover; }
    px[o + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
}
g.Sky = { prepare, paint };
})(window);
