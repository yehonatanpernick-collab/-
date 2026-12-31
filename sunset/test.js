// node sunset/test.js
globalThis.window = {};
const assert = require('assert'), M = require('./model.js'), S = require('./sites.js');
const tlv = { lat: 32.0853, lon: 34.7818, hz: Array(35).fill(0), sea: '1'.repeat(35) };
const hm = t => new Intl.DateTimeFormat('en-GB', { timeZone: M.TZ, hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(t);
for (const d of ['2026-03-20', '2026-06-21', '2026-12-21', '2026-12-31']) { const s = M.sunsetOf(tlv, d); console.log(d, hm(s.official), s.az.toFixed(1)); }
// Seasons: azimuth is due west at the equinox, ~27-30 deg either side at the solstices.
assert(Math.abs(M.sunsetOf(tlv, '2026-03-20').az - 270) < 1);
assert(Math.abs(M.sunsetOf(tlv, '2026-06-21').az - 298.5) < 1);
assert(Math.abs(M.sunsetOf(tlv, '2026-12-21').az - 242) < 1);
const site = id => S.find(s => s.id === id);
const gap = id => { const r = M.sunsetOf(site(id), '2026-12-31'); return (r.seen - r.official) / 60000; };
console.log('minutes vs official: meron', gap('meron').toFixed(1), 'jaffa', gap('jaffa').toFixed(1), 'masada', gap('masada').toFixed(1));
assert(gap('meron') > 3 && gap('meron') < 8); assert(Math.abs(gap('jaffa')) < 2.5); assert(gap('masada') < -10);
const layer = ([low, mid, high]) => ({ low, mid, high }), odds = (c, aod) => M.odds({ here: layer(c[0]), path: c.slice(1).map(layer), aod, horizon: 0 }).z;
// Real evenings scored by tools/calibrate.py: both sides of the formula must agree.
for (const [c, aod, z] of [
  [[[.18, .03, .02], [.23, 0, .03], [.14, 0, .06], [.44, 0, .09]], .04, -2.904], [[[.17, .35, .92], [.39, .24, .99], [.15, .11, .98], [.13, .02, .4]], .04, .183],
  [[[.32, .67, .99], [.28, .54, .98], [.22, .42, .98], [.37, .47, 1]], .16, -2.869], [[[.07, .09, .82], [.03, .06, .45], [.04, .07, .06], [0, 0, 0]], .14, .874],
]) assert(Math.abs(odds(c, aod) - z) < .01, 'formula drifted from the fit: ' + odds(c, aod) + ' / ' + z);
const sky = (here, path, aod = .1) => M.percent(odds([here, path, path, path], aod)), none0 = [0, 0, 0];
const v = { clear: sky(none0, none0), cirrus: sky([0, 0, .6], none0), alto: sky([0, .5, 0], none0), blocked: sky([0, 0, .6], [0, .8, .5]), overcast: sky([1, .5, 0], [1, .5, 0]), dust: sky([0, 0, .6], none0, 1.2) };
console.log(v);
assert(v.clear < 3);                         // a clean sky is pretty but almost never red
assert(v.cirrus > 45 && v.alto > 25 && v.blocked < 5 && v.overcast < 5 && v.dust < v.cirrus - 12);
const j = M.sunsetOf(site('jaffa'), '2026-12-31'), mins = k => (j[k] - j.official) / 60000;
console.log('red window, minutes after sunset:', mins('redFrom').toFixed(1), mins('redMid').toFixed(1), mins('redHigh').toFixed(1));
assert(mins('redFrom') > 1 && mins('redHigh') > 9 && mins('redHigh') < 16);
// Synthetic payloads in the shape the APIs document, to exercise build() and missing data.
const now = Date.parse('2026-12-31T08:00:00Z'), pl = M.plan(S, now);
const time = Array.from({ length: 168 }, (_, i) => Date.parse(pl.days[0] + 'T00:00:00Z') / 1000 + i * 3600);
const hourly = { time };
for (const m of M.MODELS) for (const k of ['cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'precipitation'])
  hourly[k + '_' + m.id] = time.map((_, i) => m.id === 'meteofrance_seamless' && i > 90 ? null : k === 'cloud_cover_high' ? 40 : 0);
const r = M.build(S, { plan: pl, forecast: pl.points.map(() => ({ hourly })), air: null, met: null }, now);
assert.equal(r.sites.length, S.length); assert.equal(r.sites[0].days[0].models.length, M.MODELS.length); assert.equal(r.sites[0].days[6].models.length, M.MODELS.length - 1);
const usual = 100 / (1 + Math.exp(1.54)), days = r.sites[0].days.map(d => d.score);           // an ordinary January evening
console.log('same sky, 0 to 6 days ahead', days.map(x => x.toFixed(1)).join(' '));
assert(days[0] > 20 && days[0] < 40);
assert(Math.abs(days[6] - usual) < Math.abs(days[1] - usual) * .6);          // a far day says less
const only = id => ({ plan: pl, forecast: pl.points.map(() => ({ hourly: Object.fromEntries(Object.entries(hourly).filter(([k]) => k === 'time' || k.endsWith(id))) })), air: null, met: null });
const one = M.build(S, only('gfs_seamless'), now).sites[0].days[1].score;
assert(Math.abs(one - usual) < Math.abs(days[1] - usual));                   // and so does a single model
// Asked for one model only, Open-Meteo leaves its name out of the answer.
const bare = { ...only('gfs_seamless'), asked: ['meteofrance_seamless'], forecast: pl.points.map(() => ({ hourly: { time, cloud_cover_low: hourly.cloud_cover_low_gfs_seamless, cloud_cover_mid: hourly.cloud_cover_mid_gfs_seamless, cloud_cover_high: hourly.cloud_cover_high_gfs_seamless, precipitation: hourly.precipitation_gfs_seamless } })) };
assert.deepEqual(M.build(S, bare, now).sources.models, ['meteofrance_seamless']);
const dh = M.hoursOf(S, pl.days), dir = { run: 'x', rows: Object.fromEntries(dh.map(t => [t, { low: pl.points.map(() => 0), mid: pl.points.map(() => 0), high: pl.points.map(() => 40) }])) };
const dr = M.build(S, { plan: pl, forecast: null, air: null, met: null, direct: { icon_seamless: dir, ukmo_seamless: dir, ecmwf_aifs: dir, ecmwf_ifs025: dir } }, now);
assert(dr.sites.every(s => s.days.every(d => d.models.length === 4 && d.score > 10 && d.path.length === 3)));   // models read directly, no Open-Meteo
const none = M.build(S, { plan: pl, forecast: pl.points.map(() => ({})), air: null, met: null }, now);
assert.equal(none.sites[0].days[0].score, null);
require('./climate.js');
assert(S.every(s => window.CLIMATE[s.id] && window.CLIMATE[s.id].length === 12));
console.log('ok,', pl.points.length, 'forecast points');
