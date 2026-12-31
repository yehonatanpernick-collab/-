// node sunset/test.js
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
const none0 = { low: 0, mid: 0, high: 0 }, sky = o => ({ ...none0, ...o });
const sc = (here, path = none0, o = {}) => M.score({ here: sky(here), path: [1, 2, 3].map(() => sky(path)), rain: 0, aod: .1, horizon: 0, ...o }).total;
const v = { clear: sc({}), cirrus: sc({ high: .5 }, { high: .3 }), alto: sc({ mid: .45 }), blocked: sc({ high: .5 }, { low: 1 }), overcast: sc({ low: 1, high: .5 }), dust: sc({ high: .5 }, {}, { aod: 1.2 }) };
console.log(v);
assert(v.clear === 0);                       // a clean sky is pretty but never red
assert(v.cirrus > 80 && v.alto > 65 && v.blocked < 5 && v.overcast < 8 && v.dust < 40);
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
assert(r.sites[0].days[0].score > 60);
const one = M.build(S, { plan: pl, forecast: pl.points.map(() => ({ hourly: Object.fromEntries(Object.entries(hourly).filter(([k]) => k === 'time' || k.endsWith('gfs_seamless'))) })), air: null, met: null }, now);
assert(one.sites[0].days[0].conf < 50);   // a single model is never "high confidence"
assert(r.sites[0].days[0].conf > 85);
const dh = M.hoursOf(S, pl.days), dir = { run: 'x', rows: Object.fromEntries(dh.map(t => [t, { low: pl.points.map(() => 0), mid: pl.points.map(() => 0), high: pl.points.map(() => 40) }])) };
const dr = M.build(S, { plan: pl, forecast: null, air: null, met: null, direct: { icon_seamless: dir, ukmo_seamless: dir, ecmwf_aifs: dir, ecmwf_ifs025: dir } }, now);
assert(dr.sites.every(s => s.days.every(d => d.models.length === 4 && d.score > 60)));   // models read directly, no Open-Meteo
const none = M.build(S, { plan: pl, forecast: pl.points.map(() => ({})), air: null, met: null }, now);
assert.equal(none.sites[0].days[0].score, null);
console.log('ok,', pl.points.length, 'forecast points');
