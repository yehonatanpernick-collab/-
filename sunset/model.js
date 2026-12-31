// Data fetching, astronomy and the chance of a red sky. Runs unchanged in the browser and in Node.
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
function horizonAt(site, az) {
  const x = Math.max(0, Math.min(site.hz.length - 1.001, (az - 236) / 2)), i = Math.floor(x);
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
  // Clouds turn red once the sun is under the horizon and lights them from below. Overhead cloud at height h
  // stays lit until the sun is acos(R/(R+h)) down: about 2 deg for 4 km cloud, 3 deg for 9 km cloud.
  const down = deg => bisect(t => sun(t, site.lat, site.lon).alt + deg, noon, late);
  const red = down(2), redFrom = down(1.4), redMid = down(2.2), redHigh = down(3.1);
  const i = Math.max(0, Math.min(site.sea.length - 1, Math.round((az - 236) / 2)));
  return { official, seen, red, redFrom, redMid, redHigh, az, horizon: horizonAt(site, az), sea: site.sea[i] === '1' };
}

/* ---------- Sources ---------- */
// Weights: the first three were checked against photographs, the best of them counts three times. The rest have no
// public archive to check against, so each gets one plain vote.
const MODELS = [
  { id: 'ecmwf_aifs', name: 'AIFS (בינה מלאכותית, ECMWF)', w: 3, direct: true },   // only in the daily update
  { id: 'gfs_seamless', name: 'GFS (אמריקאי)', w: 1 },
  { id: 'ukmo_seamless', name: 'UKMO (בריטי)', w: 1 },
  { id: 'ecmwf_ifs025', name: 'ECMWF (אירופי)', w: 1 },
  { id: 'icon_seamless', name: 'ICON (גרמני)', w: 1 },
  { id: 'meteofrance_seamless', name: 'Météo‑France (צרפתי)', w: 1 },
];
// MET Norway's forecast for this region is itself driven by ECMWF, so it adds only half a vote.
const METNO = { id: 'metno', name: 'MET Norway (נורווגי)', w: 0.5 };
const VARS = ['cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'precipitation'];

function dest(lat, lon, az, km) {
  const p = lat * RAD, s = km / 6371, a = az * RAD;
  const la = Math.asin(Math.sin(p) * Math.cos(s) + Math.cos(p) * Math.sin(s) * Math.cos(a));
  return [la / RAD, lon + Math.atan2(Math.sin(a) * Math.sin(s) * Math.cos(p), Math.cos(s) - Math.sin(p) * Math.sin(la)) / RAD];
}
const snap = v => Math.round(v * 2) / 2;   // path points are shared on a half-degree grid
const localDate = ms => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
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
    const az = sunsetOf(s, days[3]).az;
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

// Hours that bracket the red minutes at every place: all a daily update needs to download.
function hoursOf(sites, days) {
  const h = new Set();
  for (const d of days) for (const s of sites) { const t = Math.floor(sunsetOf(s, d).red / 3600e3) * 3600; h.add(t); h.add(t + 3600); }
  return [...h].sort((a, b) => a - b);
}
// direct = output of tools/models.py: models read from the weather services themselves.
async function fetchAll(sites, now, onStep = () => {}, direct = null) {
  const pl = plan(sites, now), asked = MODELS.filter(m => !m.direct && !(direct && direct[m.id])).map(m => m.id);
  const range = `&start_date=${pl.days[0]}&end_date=${pl.days[DAYS - 1]}&timezone=UTC&timeformat=unixtime`;
  onStep('forecast', 'load'); onStep('air', 'load'); onStep('metno', 'load');
  const step = (name, p) => p.then(v => { onStep(name, 'ok'); return v; }, e => { onStep(name, 'err'); return null; });
  const [forecast, air, met] = await Promise.all([
    step('forecast', getJSON('https://api.open-meteo.com/v1/forecast?' + coords(pl.points) + '&hourly=' + VARS.join(',') + '&daily=sunset&models=' + asked.join(',') + range).then(asList)),
    // CAMS only reaches about five days, so ask by number of days rather than by date range.
    step('air', getJSON('https://air-quality-api.open-meteo.com/v1/air-quality?' + coords(sites.map(s => [s.lat, s.lon])) + '&hourly=aerosol_optical_depth,dust&forecast_days=7&timezone=UTC&timeformat=unixtime').then(asList)),
    step('metno', metAll(sites.map(s => [s.lat, s.lon]))
      .then(a => { if (!a.some(Boolean)) throw new Error('none'); return a; })),
  ]);
  let metPath = null;
  // Open-Meteo down or over quota: MET Norway alone can still cover the clouds to the west.
  if (!forecast && !direct && met) metPath = await metAll(pl.points.slice(sites.length));
  if (!forecast && !direct && !metPath) throw new Error('no forecast source');
  return { plan: pl, asked, forecast, air, met, metPath, direct };
}

/* ---------- The chance of red ---------- */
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
   with the clouds three models had forecast a day earlier. It returns log-odds that the sky turns clearly red.
   here/path are cloud fractions 0..1: {low, mid, high}; path = 120, 250 and 500 km toward the sun. */
const KNOTS = [0, .1, .25, .5, .75, 1], knots = v => KNOTS.map((k, i) => [k, v[i]]);
const FIT = {
  base: -1.076, high: knots([0, .737, 1.039, 1.575, 2.12, 3.146]), mid: knots([0, .494, .601, .87, .87, 1.962]),
  clear: -3.071, low: -1.535, haze: -.392,                       // no cloud to light, low cloud in front, dusty air
  path: [[0, -2.342, 0], [-.028, -1.308, -1.196], [-.114, -1.107, -1.68]],
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const loss = (p, i) => FIT.path[i].reduce((a, k, j) => a + k * p[j], 0);
// Share of the light left after the clouds at 120, 250 and 500 km. Only for pictures and words; the chance uses the sum itself.
const through = path => path.map((p, i) => Math.exp(.6 * loss(p, i)));
function odds({ here, path, aod, horizon }) {
  // The clouds you watch are partly overhead and partly toward the sun.
  const high = .6 * here.high + .4 * path[0].high, mid = .6 * here.mid + .4 * path[0].mid;
  const h = curve(high, FIT.high), m = curve(mid, FIT.mid), block = path.reduce((a, p, i) => a + loss([p.low, p.mid, p.high], i), 0);
  const z = FIT.base + h + m + FIT.clear * Math.exp(-Math.max(high, mid) / .06) + FIT.low * here.low + block + FIT.haze * Math.log(clamp(aod ?? .2, .03, 1.5) / .15)
    + curve(horizon, [[2, 0], [5, -.15], [10, -.3]]);             // hills hide the lowest, reddest strip (small guess, not fitted)
  return { z, light: Math.exp(.6 * block), highShare: h + m > 0 ? h / (h + m) : 0 };
}
// A forecast fades with time: how much of its signal was left in the photographs, by hours ahead. What is missing is
// filled with the usual chance in Israel that month (two years of forecasts at the 68 places).
const FADE = [[24, 1], [72, .8], [120, .55], [168, .38]], USUAL = [-1.54, -2.07, -1.85, -2.01, -1.73, -3.09, -3.95, -3.11, -2.99, -1.55, -1.38, -1.58];
const percent = z => 100 / (1 + Math.exp(-z));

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
    const v = VARS.map(k => at(h.time, only ? raw.asked[0] === model && h[k] : h[k + '_' + model], sec));
    return v[0] == null || v[1] == null || v[2] == null ? null : { low: v[0] / 100, mid: v[1] / 100, high: v[2] / 100, rain: v[3] || 0 };
  };
  const out = sites.map((s, si) => ({
    id: s.id,
    days: pl.days.map((date, di) => {
      const ss = sunsetOf(s, date), sec = ss.red / 1000;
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
        rows.push({ id: m.id, w: m.w, ...odds({ here: loc, path, aod, horizon: ss.horizon }), low: loc.low, mid: loc.mid, high: loc.high, rain: loc.rain, path });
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
      if (!rows.length) return { ...res, score: null };
      const W = rows.reduce((a, r) => a + r.w, 0), mean = f => rows.reduce((a, r) => a + f(r) * r.w, 0) / W;
      // Without the best model a lone voice is over-confident (one model .55, two .7 of the signal held up).
      const voices = new Set(rows.map(r => /^(metno|ecmwf)/.test(r.id) ? 'ecmwf' : r.id)).size, sure = rows.some(r => r.id === 'ecmwf_aifs') ? 1 : [.55, .7, .85][Math.min(voices, 3) - 1];
      const keep = sure * curve((ss.red - now) / 3600e3 + 8, FADE), usual = USUAL[+date.slice(5, 7) - 1], fade = z => keep * z + (1 - keep) * usual;   // runs are ~8 h old
      const z = fade(mean(r => r.z));
      res.score = percent(z);                                    // chance, in %, of a clearly red sky
      res.some = percent(1.165 + .888 * z);                      // chance of at least a little red (fitted on 280 evenings judged by eye)
      res.keep = keep;
      for (const k of ['low', 'mid', 'high', 'rain', 'light', 'highShare']) res[k] = mean(r => r[k]);
      res.path = REACH.map((_, i) => ['low', 'mid', 'high'].map(k => mean(r => r.path[i][k])));
      res.models = rows.map(({ id, z, low, mid, high }) => ({ id, score: percent(fade(z)), low, mid, high }));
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
const api = { hoursOf, TZ, DAYS, REACH, MODELS, METNO, sun, sunsetOf, horizonAt, apparent, plan, fetchAll, build, odds, percent, through, localDate };
g.SunsetModel = api;
if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
