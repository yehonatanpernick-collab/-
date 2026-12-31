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
const base = { low: 0, mid: 0, high: 0, pathLow: 0, pathMid: 0, pathHigh: 0, rain: 0, aod: .1, horizon: 0 }, sc = o => M.score({ ...base, ...o }).total;
const v = { clear: sc({}), cirrus: sc({ high: .45 }), overcast: sc({ low: 1 }), blocked: sc({ high: .45, pathLow: 1 }), dust: sc({ aod: 1.2 }) };
console.log(v);
assert(v.cirrus > 90 && v.clear > 55 && v.clear < 70 && v.overcast < 10 && v.blocked < 15 && v.dust < 25);
// Synthetic payloads in the shape the APIs document, to exercise build() and missing data.
const now = Date.parse('2026-12-31T08:00:00Z'), pl = M.plan(S, now);
const time = Array.from({ length: 168 }, (_, i) => Date.parse(pl.days[0] + 'T00:00:00Z') / 1000 + i * 3600);
const hourly = { time };
for (const m of M.MODELS) for (const k of ['cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'precipitation'])
  hourly[k + '_' + m.id] = time.map((_, i) => m.id === 'meteofrance_seamless' && i > 90 ? null : k === 'cloud_cover_high' ? 40 : 0);
const r = M.build(S, { plan: pl, forecast: pl.points.map(() => ({ hourly })), air: null, met: null }, now);
assert.equal(r.sites.length, S.length); assert.equal(r.sites[0].days[0].models.length, 5); assert.equal(r.sites[0].days[6].models.length, 4);
assert(r.sites[0].days[0].score > 80);
const one = M.build(S, { plan: pl, forecast: pl.points.map(() => ({ hourly: Object.fromEntries(Object.entries(hourly).filter(([k]) => k === 'time' || k.endsWith('gfs_seamless'))) })), air: null, met: null }, now);
assert(one.sites[0].days[0].conf < 50);   // a single model is never "high confidence"
assert(r.sites[0].days[0].conf > 85);
const none = M.build(S, { plan: pl, forecast: pl.points.map(() => ({})), air: null, met: null }, now);
assert.equal(none.sites[0].days[0].score, null);
console.log('ok,', pl.points.length, 'forecast points');
