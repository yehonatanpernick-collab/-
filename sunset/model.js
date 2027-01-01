// Data fetching, astronomy and the chance of every kind of sunset. Runs unchanged in the browser and in Node.
(function (g) {
'use strict';
const TZ = 'Asia/Jerusalem', DAYS = 7, RAD = Math.PI / 180;

/* ---------- Sun ---------- */
// NOAA solar position. Returns geometric altitude and azimuth (deg).
function sun(ms, lat, lon) {
  const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
  const L = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
  const om = 125.04 - 1934.136 * T;
  const lam = L + C - 0.00569 - 0.00478 * Math.sin(om * RAD);
  const eps = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(om * RAD);
  const dec = Math.asin(Math.sin(eps * RAD) * Math.sin(lam * RAD));
  const y = Math.tan(eps * RAD / 2) ** 2;
  const eot = 4 / RAD * (y * Math.sin(2 * L * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L * RAD) -
    0.5 * y * y * Math.sin(4 * L * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));
  const minutes = (ms % 86400000) / 60000;
  const ha = ((minutes + eot + 4 * lon) / 4 - 180) * RAD, p = lat * RAD;
  const alt = Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(p) - Math.tan(dec) * Math.cos(p));
  return { alt: alt / RAD, az: (az / RAD + 180 + 360) % 360 };
}
// Altitude as seen through the atmosphere (Saemundsson).
const apparent = alt => alt + 1.02 / Math.tan((alt + 10.3 / (alt + 5.11)) * RAD) / 60;
// The horizon of a place: one value every 2 degrees from azimuth 210 (tools/horizon.py), or from the place's own `from`.
const slot = (site, az, last) => Math.max(0, Math.min(last, (az - (site.from ?? 210)) / 2));
function horizonAt(site, az) {
  const x = slot(site, az, site.hz.length - 1.001), i = Math.floor(x);
  return site.hz[i] + (site.hz[i + 1] - site.hz[i]) * (x - i);
}
function bisect(f, a, b) {           // f(a) > 0 > f(b)
  for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; }
  return (a + b) / 2;
}
function sunsetOf(site, date) {
  const noon = Date.parse(date + 'T10:00:00Z'), late = noon + 9 * 3600e3;
  const official = bisect(t => sun(t, site.lat, site.lon).alt + 0.833, noon, late);
  // Upper limb disappears behind the real terrain or sea horizon at this spot.
  const seen = bisect(t => { const s = sun(t, site.lat, site.lon); return apparent(Math.max(s.alt, -3)) + 0.267 - horizonAt(site, s.az); }, noon, late);
  const az = sun(seen, site.lat, site.lon).az;
  // The clouds are read when the sun is 2 deg under the horizon and lights them from below.
  return { official, seen, dusk: down(site, date, 2), az, horizon: horizonAt(site, az), sea: site.sea[Math.round(slot(site, az, site.sea.length - 1))] === '1' };
}
const down = (site, date, deg) => { const noon = Date.parse(date + 'T10:00:00Z'); return bisect(t => sun(t, site.lat, site.lon).alt + deg, noon, noon + 9 * 3600e3); };
// When each colour is at its best, in degrees of the sun under the horizon (minus = still up): where 24,959 of the photographs showed
// clearly more of it than the same camera shows on a grey evening. Overhead cloud 9 km up stays lit until about 3 deg.
const GLOW = { red: [1.4, 3.7], orange: [0, 2.9], pink: [.9, 3.3], gold: [-2, 2], clear: [-2, 3] };
// Golden light and the sun itself stay low: at a viewpoint where mountains hide them early, their best time comes as much earlier.
const glow = (site, date, name) => {
  const w = (GLOW[name] || [0, 0]).map(deg => down(site, date, deg)); if (name !== 'gold' && name !== 'clear' || site.kind === 'יישוב') return w;
  const s = sunsetOf(site, date), early = s.official - s.seen; return early > 3 * 60e3 ? w.map(t => t - early) : w;
};

/* ---------- Sources ---------- */
// Weights: the first three were checked against photographs, the best of them counts three times. The rest have no
// public archive to check against, so each gets one plain vote.
const MODELS = [
  { id: 'ecmwf_aifs', name: 'AIFS (בינה מלאכותית, ECMWF)', w: 3, om: 'ecmwf_aifs025_single' },   // om: its name at Open-Meteo
  { id: 'gfs_seamless', name: 'GFS (אמריקאי)', w: 1 },
  { id: 'ukmo_seamless', name: 'UKMO (בריטי)', w: 1 },
  { id: 'ecmwf_ifs025', name: 'ECMWF (אירופי)', w: 1 },
  { id: 'icon_seamless', name: 'ICON (גרמני)', w: 1 },
  { id: 'meteofrance_seamless', name: 'Météo‑France (צרפתי)', w: 1 },
];
// MET Norway's forecast for this region is itself driven by ECMWF, so it adds only half a vote.
const METNO = { id: 'metno', name: 'MET Norway (נורווגי)', w: 0.5 };
const atOM = id => (MODELS.find(m => m.id === id) || {}).om || id;
const VARS = ['cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'precipitation'];

function dest(lat, lon, az, km) {
  const p = lat * RAD, s = km / 6371, a = az * RAD;
  const la = Math.asin(Math.sin(p) * Math.cos(s) + Math.cos(p) * Math.sin(s) * Math.cos(a));
  return [la / RAD, lon + Math.atan2(Math.sin(a) * Math.sin(s) * Math.cos(p), Math.cos(s) - Math.sin(p) * Math.sin(la)) / RAD];
}
const snap = v => Math.round(v * 2) / 2;   // path points are shared on a half-degree grid
const ymd = new Intl.DateTimeFormat('en-US', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const localDate = ms => { const p = Object.fromEntries(ymd.formatToParts(ms).map(x => [x.type, x.value])); return `${p.year}-${p.month}-${p.day}`; };
function dayList(now) {
  const t0 = Date.parse(localDate(now) + 'T12:00:00Z');
  return Array.from({ length: DAYS }, (_, i) => new Date(t0 + i * 86400e3).toISOString().slice(0, 10));
}
// Light that reaches a cloud from below grazes the ground sqrt(2Rh) away: ~225 km for 4 km cloud, ~340 km for
// 9 km cloud, and farther for cloud seen low in the west. Cloud on that path shuts the light off, so the sky is
// sampled at 120, 250 and 500 km toward the sun (the distances that mattered in the photographs).
const REACH = [120, 250, 500];
function plan(sites, now) {
  const points = sites.map(s => [s.lat, s.lon]), index = new Map(), days = dayList(now);
  const add = ([la, lo]) => {
    const k = snap(la) + ',' + snap(lo);
    if (!index.has(k)) { index.set(k, points.length); points.push([snap(la), snap(lo)]); }
    return index.get(k);
  };
  const path = sites.map(s => {
    const az = sun(down(s, days[3], 2), s.lat, s.lon).az;      // as in the photographs: where the sun is when it lights the cloud, not where a mountain hid it
    return REACH.map(km => add(dest(s.lat, s.lon, az, km)));
  });
  return { points, path, days };
}

async function getJSON(url, ms = 25000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, ...(g.FETCH_HEADERS ? { headers: g.FETCH_HEADERS } : {}) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
const coords = pts => 'latitude=' + pts.map(p => p[0].toFixed(3)).join(',') + '&longitude=' + pts.map(p => p[1].toFixed(3)).join(',');
const asList = j => Array.isArray(j) ? j : [j];

async function pool(items, n, fn) {
  const out = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; try { out[k] = await fn(items[k]); } catch { out[k] = null; } } }));
  return out;
}

const wait = ms => new Promise(r => setTimeout(r, ms));
// MET Norway throttles bursts: go gently and retry what it refused.
const metAll = async pts => {
  const out = await pool(pts, 3, metAt);
  for (let n = 0; n < 2 && out.some(x => !x); n++) {
    const miss = pts.map((_, i) => i).filter(i => !out[i]);
    if (miss.length === pts.length) break;          // unreachable, not throttled
    await wait(2500 * (n + 1));
    (await pool(miss, 2, i => metAt(pts[i]))).forEach((v, k) => { out[miss[k]] = v; });
  }
  return out;
};
const metAt = p => getJSON(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${p[0].toFixed(3)}&lon=${p[1].toFixed(3)}`);

// Hours that bracket the colours at every place: all a daily update needs to download.
function hoursOf(sites, days) {
  const h = new Set();
  for (const d of days) for (const s of sites) { const t = Math.floor(sunsetOf(s, d).dusk / 3600e3) * 3600; h.add(t); h.add(t + 3600); }
  return [...h].sort((a, b) => a - b);
}
// The daily update can wait: a service that did not answer is asked once more a minute later. An open page has the saved copy meanwhile.
const again = f => f().catch(e => g.FETCH_AGAIN ? new Promise(r => setTimeout(r, g.FETCH_AGAIN)).then(f) : Promise.reject(e));
// direct = output of tools/models.py: models read from the weather services themselves.
async function fetchAll(sites, now, onStep = () => {}, direct = null) {
  const pl = plan(sites, now), asked = MODELS.filter(m => !(direct && direct[m.id])).map(m => m.id);
  const range = `&start_date=${pl.days[0]}&end_date=${pl.days[DAYS - 1]}&timezone=UTC&timeformat=unixtime`;
  onStep('forecast', 'load'); onStep('air', 'load'); onStep('metno', 'load');
  const step = (name, p) => p.then(v => { onStep(name, 'ok'); return v; }, e => { onStep(name, 'err', e.message); return null; });
  const [forecast, air, met] = await Promise.all([
    step('forecast', again(() => getJSON('https://api.open-meteo.com/v1/forecast?' + coords(pl.points) + '&hourly=' + VARS.join(',') + '&daily=sunset&models=' + asked.map(atOM).join(',') + range)).then(asList)),
    // CAMS only reaches about five days, so ask by number of days rather than by date range.
    step('air', again(() => getJSON('https://air-quality-api.open-meteo.com/v1/air-quality?' + coords(sites.map(s => [s.lat, s.lon])) + '&hourly=aerosol_optical_depth,dust&forecast_days=7&timezone=UTC&timeformat=unixtime')).then(asList)),
    step('metno', metAll(sites.map(s => [s.lat, s.lon]))
      .then(a => { if (!a.some(Boolean)) throw new Error('none'); return a; })),
  ]);
  let metPath = null;
  // Open-Meteo down or over quota: MET Norway alone can still cover the clouds to the west.
  if (!forecast && !direct && met) metPath = await metAll(pl.points.slice(sites.length));
  if (!forecast && !direct && !metPath) throw new Error('no forecast source');
  return { plan: pl, asked, forecast, air, met, metPath, direct };
}

/* ---------- The chance of every kind ---------- */
const curve = (x, pts) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, b] = pts[i - 1], [c, d] = pts[i]; return b + (d - b) * (x - a) / (c - a); }
  return pts[pts.length - 1][1];
};
// Linear in time between hourly values; null when either side is missing.
function at(times, vals, sec, maxGap = Infinity) {
  if (!vals || !times.length) return null;
  let i = 0; while (i < times.length - 1 && times[i + 1] <= sec) i++;
  if (times[i] > sec || i >= times.length - 1) return null;
  if (times[i + 1] - times[i] > maxGap) return null;
  const a = vals[i], b = vals[i + 1]; if (a == null || b == null) return null;
  return a + (b - a) * (sec - times[i]) / (times[i + 1] - times[i]);
}
/* Fitted by tools/calibrate.py on 15,017 evenings photographed by 38 cameras (USA, 2025-03 to 2026-12), each compared
   with the clouds three models had forecast a day earlier. An evening is exactly one of the eight kinds.
   FIT: one row of log-odds against a grey evening for each kind but the last. here/path are cloud fractions 0..1:
   {low, mid, high}; path = 120, 250 and 500 km toward the sun. */
const KINDS = ['red', 'orange-pink', 'orange-gold', 'pink-gold', 'pink', 'gold', 'clear', 'grey'];
const NAMES = { red: [0], orange: [1, 2], pink: [1, 3, 4], gold: [2, 3, 5], clear: [6], grey: [7] };     // every kind whose name has the word
const KNOTS = [0, .1, .25, .5, .75, 1];
const FIT = [
  { base: 0.047, high: [0, 0.682, 1.137, 1.75, 2.128, 2.803], mid: [0, 0.921, 0.5, 0.696, 0.542, 1.193], low: [0, -0.99, -2.006, -2.467, -4.337, -5.38],
    path: [[0.385, -2.294, 0], [-0.48, -2.148, -1.462], [-0.293, -1.237, -2.327]], bare: [-0.547, -1.891], haze: [-0.678, -0.509] },
  { base: 2.272, high: [0, 0.323, 0.437, 0.684, 0.667, 0.013], mid: [0, 0.291, -0.077, -0.556, -1.123, -0.685], low: [0, -0.795, -2.038, -2.349, -3.814, -5.656],
    path: [[0.06, -1.441, 0], [-0.357, -1.191, -1.395], [0.023, -0.321, -1.364]], bare: [0.059, -1.407], haze: [-0.495, -0.272] },
  { base: 2.757, high: [0, -0.314, -0.431, -0.391, -0.557, -1.88], mid: [0, 0.222, -0.057, -0.807, -1.395, -1.464], low: [0, -0.641, -1.739, -2.119, -3.657, -5.981],
    path: [[-0.05, -0.825, 0], [-0.416, -0.374, -0.91], [0.017, 0.067, -0.554]], bare: [0.113, -1.472], haze: [-0.29, -0.555] },
  { base: 1.304, high: [0, -0.018, -0.071, -0.064, -0.155, -1.202], mid: [0, 0.038, -0.15, -0.718, -1.203, -1.296], low: [0, -0.535, -1.432, -1.672, -2.741, -4.587],
    path: [[-0.012, -0.69, 0], [-0.255, -0.385, -0.831], [0.086, 0.097, -0.526]], bare: [0.161, -0.842], haze: [-0.336, -0.243] },
  { base: 0.287, high: [0, -0.054, -0.058, 0.088, 0.017, -0.311], mid: [0, 0.197, 0.039, -0.232, -0.474, -0.159], low: [0, -0.286, -0.829, -0.96, -1.632, -2.365],
    path: [[-0.007, -0.611, 0], [-0.223, -0.404, -0.607], [0.002, -0.107, -0.462]], bare: [-0.017, -0.857], haze: [-0.076, -0.193] },
  { base: 1.698, high: [0, -0.497, -0.639, -0.762, -0.814, -2.181], mid: [0, 0.12, 0.096, -0.527, -0.87, -1.593], low: [0, -0.43, -1.041, -1.368, -2.639, -4.83],
    path: [[-0.001, -0.389, 0], [-0.322, 0.22, -0.318], [0.01, 0.238, 0.062]], bare: [0.161, -1.159], haze: [-0.268, -0.544] },
  { base: 3.431, high: [0, 0.072, -0.119, -0.566, -1.282, -3.411], mid: [0, -0.57, -1.529, -2.718, -3.989, -3.566], low: [0, -0.947, -2.729, -3.042, -4.355, -7.303],
    path: [[-0.551, 0.098, 0], [0.033, -0.32, -0.897], [0.195, 0.564, -0.719]], bare: [0.401, 0.563], haze: [-0.472, -0.336] },
];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const step = (v, x) => curve(x, KNOTS.map((k, i) => [k, v[i]]));
// What cloud on the way costs in vivid colour, and the share of light left after 120, 250 and 500 km. Only for pictures and words.
const PATH = [[0, -1.59, 0], [-0.201, -1.231, -1.021], [-0.015, -0.681, -1.243]];
const through = path => path.map((p, i) => Math.exp(PATH[i].reduce((a, k, j) => a + k * p[j], 0)));
// The clouds you watch are partly overhead and partly toward the sun.
const aloft = (here, near) => ({ high: .6 * here.high + .4 * near.high, mid: .6 * here.mid + .4 * near.mid });
function odds({ here, path, aod }) {
  const { high, mid } = aloft(here, path[0]), h = Math.log(clamp(aod ?? .2, .03, 1.5) / .15);
  const bare = [Math.exp(-Math.max(high, mid) / .06), Math.exp(-Math.max(high, mid, here.low) / .1)];      // no cloud to light
  return FIT.map(f => f.base + step(f.high, high) + step(f.mid, mid) + step(f.low, here.low) + f.bare[0] * bare[0] + f.bare[1] * bare[1]
    + f.haze[0] * h + f.haze[1] * Math.max(h, 0) ** 2 + path.reduce((a, p, i) => a + f.path[i][0] * p.low + f.path[i][1] * p.mid + f.path[i][2] * p.high, 0));
}
const share = z => { const e = [...z, 0], t = Math.max(...e), x = e.map(v => Math.exp(v - t)), s = x.reduce((a, b) => a + b); return x.map(v => 100 * v / s); };   // log-odds to %
// Vivid colour of any hue: how much of it there was inside each kind, then matched to how often it really came.
const VIVID = [.95, .55, .24, .23, .25];
const vivid = kinds => { const s = clamp(VIVID.reduce((a, v, i) => a + v * kinds[i] / 100, 0), 1e-4, .999); return 100 / (1 + Math.exp(-.99 - 1.53 * Math.log(s / (1 - s)))); };
// A forecast fades with time: how much of its signal was left in the photographs, by hours ahead. What is missing is
// filled with what is usual in Israel that month (tools/climate.py; January first, kinds as in FIT).
const FADE = [[24, 1], [72, .86], [120, .68], [168, .53]];
const USUAL = [
  [-1.61, -0.7, -0.44, -1.34, -1.57, -0.65, 0.46], [-2.09, -0.43, 0.13, -0.85, -1.23, -0.05, 1.05], [-2.11, -0.65, -0.28, -1.17, -1.4, -0.56, 0.93],
  [-2.39, -0.56, -0.22, -1.1, -1.42, -0.66, 1.29], [-1.3, 0.24, 0.43, -0.44, -0.92, -0.01, 1.96], [-1.23, 1.01, 1.38, 0.49, -0.47, 0.72, 3.72],
  [-2.29, 0.84, 1.36, 0.48, -0.55, 0.74, 3.84], [-1.66, 0.72, 1.11, 0.26, -0.55, 0.44, 3.38], [-1.75, 0.72, 1.19, 0.27, -0.55, 0.59, 3.27],
  [-0.26, 0.51, 0.63, -0.3, -0.79, 0.01, 2.43], [-0.64, 0.36, 0.53, -0.38, -0.82, 0.13, 1.8], [-1.8, -0.58, -0.16, -1.08, -1.3, -0.3, 0.58],
];

function metClouds(j, sec) {
  const ts = j && j.properties && j.properties.timeseries; if (!ts) return null;
  let a = null, b = null;
  for (const t of ts) { const s = Date.parse(t.time) / 1000; if (s <= sec) a = [s, t]; else { b = [s, t]; break; } }
  if (!a || !b || b[0] - a[0] > 6 * 3600) return null;
  const f = (sec - a[0]) / (b[0] - a[0]);
  const v = k => { const x = a[1].data.instant.details[k], y = b[1].data.instant.details[k]; return x == null || y == null ? null : (x + (y - x) * f) / 100; };
  const low = v('cloud_area_fraction_low'), mid = v('cloud_area_fraction_medium'), high = v('cloud_area_fraction_high');
  if (low == null || mid == null || high == null) return null;
  const n1 = a[1].data.next_1_hours, n6 = a[1].data.next_6_hours;
  const rain = n1 ? n1.details.precipitation_amount : n6 && n6.details ? n6.details.precipitation_amount / 6 : 0;
  return { low, mid, high, rain: rain || 0 };
}

function build(sites, raw, now) {
  const { plan: pl, air, met, metPath } = raw, forecast = raw.forecast || [], gaps = [];
  const direct = raw.direct || {}, series = {};
  for (const m in direct) {
    const time = Object.keys(direct[m].rows).map(Number).sort((a, b) => a - b);
    series[m] = { time, get: (k, pt) => time.map(t => (direct[m].rows[t][k] || [])[pt] ?? null) };
  }
  const layers = (pt, model, sec) => {
    if (series[model]) {
      const s = series[model], v = ['low', 'mid', 'high', 'rain'].map(k => at(s.time, s.get(k, pt), sec, 3600));
      return v[0] == null || v[1] == null || v[2] == null ? null : { low: v[0] / 100, mid: v[1] / 100, high: v[2] / 100, rain: v[3] };
    }
    const h = forecast[pt] && forecast[pt].hourly; if (!h) return null;
    const only = raw.asked && raw.asked.length === 1;                // Open-Meteo names the model only when asked for several
    const v = VARS.map(k => at(h.time, only ? raw.asked[0] === model && h[k] : h[k + '_' + atOM(model)], sec));
    return v[0] == null || v[1] == null || v[2] == null ? null : { low: v[0] / 100, mid: v[1] / 100, high: v[2] / 100, rain: v[3] || 0 };
  };
  const out = sites.map((s, si) => ({
    id: s.id,
    days: pl.days.map((date, di) => {
      const ss = sunsetOf(s, date), sec = ss.dusk / 1000;
      const daily = forecast[si] && forecast[si].daily;
      if (daily) {
        const k = Object.keys(daily).find(k => k.startsWith('sunset') && daily[k][di]);
        if (k) gaps.push(Math.abs(daily[k][di] * 1000 - ss.official) / 60000);
      }
      const ah = air && air[si] && air[si].hourly;
      const aod = ah ? at(ah.time, ah.aerosol_optical_depth, sec) : null, dust = ah ? at(ah.time, ah.dust, sec) : null;
      const rows = [];
      let ecPath = null;
      const row = (m, loc, path) => {
        const a = aloft(loc, path[0]), left = through(path.map(p => [p.low, p.mid, p.high]));
        rows.push({ id: m.id, w: m.w, z: odds({ here: loc, path, aod }), low: loc.low, mid: loc.mid, high: loc.high, rain: loc.rain, light: left[0] * left[1] * left[2], highShare: a.high / (a.high + a.mid || 1), path });
      };
      const locs = MODELS.map(m => layers(si, m.id, sec)), wet = locs.filter(l => l && l.rain != null);
      const rain = wet.length ? wet.reduce((a, l) => a + l.rain, 0) / wet.length : 0;   // for models published without rain
      for (const [mi, m] of MODELS.entries()) {
        const loc = locs[mi] && { ...locs[mi], rain: locs[mi].rain ?? rain }, path = pl.path[si].map(i => layers(i, m.id, sec));
        if (!loc || path.some(p => !p)) continue;
        if (m.id === 'ecmwf_ifs025') ecPath = path;
        row(m, loc, path);
      }
      if (metPath) {
        const p = pl.path[si].map(i => metClouds(metPath[i - sites.length], sec));
        if (p.every(Boolean)) ecPath = p;
      }
      const mc = met && metClouds(met[si], sec);
      if (mc && ecPath) row(METNO, mc, ecPath);
      const res = { date, ...ss, aod, dust, models: [] };
      if (!rows.length) return { ...res, kinds: null };
      const W = rows.reduce((a, r) => a + r.w, 0), mean = f => rows.reduce((a, r) => a + f(r) * r.w, 0) / W;
      // Without the best model a lone voice is over-confident (one model .63 and two .8 of the signal held up).
      const voices = new Set(rows.map(r => /^(metno|ecmwf)/.test(r.id) ? 'ecmwf' : r.id)).size, sure = rows.some(r => r.id === 'ecmwf_aifs') ? 1 : [.63, .8, .9][Math.min(voices, 3) - 1];
      const keep = sure * curve((ss.dusk - now) / 3600e3 + 8, FADE), usual = USUAL[+date.slice(5, 7) - 1], fade = z => share(z.map((v, k) => keep * v + (1 - keep) * usual[k]));   // runs are ~8 h old
      const kinds = fade(usual.map((_, k) => mean(r => r.z[k])));
      res.kinds = kinds.map(v => +v.toFixed(1));                   // chance of each of KINDS, in %, together 100
      res.vivid = vivid(kinds);                                    // chance of vivid colour, in %
      res.keep = keep;
      for (const k of ['low', 'mid', 'high', 'rain', 'light', 'highShare']) res[k] = mean(r => r[k]);
      res.path = REACH.map((_, i) => ['low', 'mid', 'high'].map(k => mean(r => r.path[i][k])));
      res.models = rows.map(({ id, z, low, mid, high }) => ({ id, kinds: fade(z).map(Math.round), low, mid, high }));
      return res;
    }),
  }));
  const seen = new Set(out.flatMap(s => s.days.flatMap(d => d.models.map(m => m.id))));
  return {
    made: now, days: pl.days, sites: out,
    runs: Object.fromEntries(Object.entries(direct).map(([k, v]) => [k, v.run])),
    sources: { models: [...seen], direct: Object.keys(direct).length, viaOpenMeteo: !!raw.forecast, air: !!air, metno: seen.has('metno'), sunsetGap: gaps.length ? Math.max(...gaps) : null },
  };
}
// Does the forecast say cloud high enough for a satellite to see it: half the sky or more, by all models together?
const overhead = d => { const w = id => (MODELS.find(m => m.id === id) || METNO).w, all = d.models.reduce((a, m) => a + w(m.id), 0); return Math.max(...['mid', 'high'].map(k => d.models.reduce((a, m) => a + m[k] * w(m.id), 0))) / all >= .5; };
const SEEN = 20;                                              // brightness above the clear level from which the satellite sees such cloud (tools/check.py)
const api = { overhead, SEEN, hoursOf, TZ, DAYS, REACH, MODELS, METNO, KINDS, NAMES, sun, sunsetOf, glow, down, horizonAt, apparent, plan, fetchAll, build, odds, share, vivid, through, localDate };
g.SunsetModel = api;
if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
