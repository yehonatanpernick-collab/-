// node sunset/test.js
globalThis.window = {};
const assert = require('assert'), M = require('./model.js'), S = require('./sites.js');
const tlv = { lat: 32.0853, lon: 34.7818, hz: Array(61).fill(0), sea: '1'.repeat(61) };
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
const layer = ([low, mid, high]) => ({ low, mid, high }), odds = (c, aod) => M.odds({ here: layer(c[0]), path: c.slice(1).map(layer), aod });
// Real evenings scored by tools/calibrate.py: both sides of the formula must agree.
for (const [c, aod, z] of [
  [[[.01,.2,.0],[.0,.52,.0],[.0,.74,.02],[.01,.76,.0]], 0.08, [-2.893, 0.322, 1.856, 0.518, -0.482, 1.817, 1.983]],
  [[[.87,.02,.0],[.68,.04,.0],[.49,.06,.0],[.53,.0,.0]], 0.03, [-4.134, -1.762, -1.7, -1.809, -1.692, -1.583, -1.758]],
  [[[.29,.02,.54],[.27,.05,.42],[.21,.11,.37],[.23,.35,.58]], 0.09, [-2.414, -0.48, -0.041, -0.745, -1.037, -0.046, -0.516]],
  [[[.0,.0,.0],[.01,.0,.01],[.0,.0,.0],[.0,.0,.0]], 0.06, [-1.629, 1.442, 1.701, 0.953, -0.485, 0.961, 4.777]],
]) odds(c, aod).forEach((v, k) => assert(Math.abs(v - z[k]) < .01, `formula drifted from the fit: ${M.KINDS[k]} ${v} / ${z[k]}`));
const sum = a => a.reduce((x, y) => x + y, 0), name = (k, n) => sum(M.NAMES[n].map(i => k[i])), colour = k => sum(k.slice(0, 6));
const sky = (here, path, aod = .1) => M.share(odds([here, path, path, path], aod)), none0 = [0, 0, 0];
const v = { clear: sky(none0, none0), cirrus: M.share(odds([[0, 0, .6], [0, 0, .4], none0, none0], .1)), full: M.share(odds([[0, 0, 1], [0, 0, 1], none0, none0], .1)), alto: M.share(odds([[0, .5, 0], [0, .3, 0], none0, none0], .1)), blocked: sky([0, 0, .6], [0, .8, .5]), overcast: sky([1, .5, 0], [1, .5, 0]) };
console.log('chance of ' + M.KINDS.join(', ')); for (const k in v) console.log(k.padEnd(9), v[k].map(x => x.toFixed(0).padStart(4)).join(''), ' vivid', M.vivid(v[k]).toFixed(0));
for (const k in v) assert(Math.abs(sum(v[k]) - 100) < 1e-6);
assert(v.clear[6] > 75 && v.clear[0] < 1 && v.overcast[7] > 60 && M.vivid(v.blocked) < M.vivid(v.cirrus) / 3);
assert(colour(v.cirrus) > 55 && colour(v.alto) > 55 && v.full[0] > 25);                 // red needs a lot of high cloud and an open way for the light
assert(M.vivid(v.cirrus) > M.vivid(v.clear) + 20 && M.vivid(v.full) > M.vivid(v.cirrus) && M.vivid(v.overcast) < 8);
const j = M.sunsetOf(site('jaffa'), '2026-12-31'), mins = n => M.glow(site('jaffa'), '2026-12-31', n).map(t => (t - j.official) / 60000);
for (const n of ['red', 'orange', 'pink', 'gold', 'clear']) console.log(n, 'minutes from sunset:', mins(n).map(x => x.toFixed(1)).join(' to '));
assert(mins('red')[0] > 1 && mins('red')[1] > 11 && mins('red')[1] < 18 && mins('gold')[0] < -11 && mins('gold')[0] > -18);
// Synthetic payloads in the shape the APIs document, to exercise build() and missing data.
const now = Date.parse('2026-12-31T08:00:00Z'), pl = M.plan(S, now);
const time = Array.from({ length: 168 }, (_, i) => Date.parse(pl.days[0] + 'T00:00:00Z') / 1000 + i * 3600);
const hourly = { time };
for (const m of M.MODELS) for (const k of ['cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'precipitation'])
  hourly[k + '_' + (m.om || m.id)] = time.map((_, i) => m.id === 'meteofrance_seamless' && i > 90 ? null : k === 'cloud_cover_high' ? 40 : 0);
const r = M.build(S, { plan: pl, forecast: pl.points.map(() => ({ hourly })), air: null, met: null }, now);
assert.equal(r.sites.length, S.length); assert.equal(r.sites[0].days[0].models.length, M.MODELS.length); assert.equal(r.sites[0].days[6].models.length, M.MODELS.length - 1);
require('./climate.js');
const jan = window.CLIMATE[S[0].id][0].slice(0, 8), usual = jan.map(x => 100 * x / 31), far = k => sum(k.map((x, i) => Math.abs(x - usual[i]))), days = r.sites[0].days.map(d => d.kinds);
const bareSky = { time, ...Object.fromEntries(Object.keys(hourly).filter(k => k !== 'time').map(k => [k, time.map(() => 0)])) };
const blue = M.build(S, { plan: pl, forecast: pl.points.map(() => ({ hourly: bareSky })), air: null, met: null }, now).sites[0].days.map(d => d.kinds);
console.log('no clouds in the forecast, 1, 3, 5, 7 days ahead, and an ordinary January'); for (const k of [...[0, 2, 4, 6].map(i => blue[i]), usual]) console.log(k.map(x => x.toFixed(0).padStart(4)).join(''));
assert([...days, ...blue].every(k => k.length === 8 && Math.abs(sum(k) - 100) < .5));
assert(blue[0][6] > 75 && blue[6][6] < 72 && far(blue[6]) < far(blue[0]) * .8);   // a far day says less
const only = id => ({ plan: pl, forecast: pl.points.map(() => ({ hourly: Object.fromEntries(Object.entries(hourly).filter(([k]) => k === 'time' || k.endsWith(id))) })), air: null, met: null });
const one = M.build(S, only('gfs_seamless'), now).sites[0].days[1].kinds;
assert(far(one) < far(days[1]));                   // and so does a single model
assert.deepEqual(M.build(S, only('ecmwf_aifs025_single'), now).sources.models, ['ecmwf_aifs']);   // Open-Meteo has its own name for the best model
// Asked for one model only, Open-Meteo leaves its name out of the answer.
const bare = { ...only('gfs_seamless'), asked: ['meteofrance_seamless'], forecast: pl.points.map(() => ({ hourly: { time, cloud_cover_low: hourly.cloud_cover_low_gfs_seamless, cloud_cover_mid: hourly.cloud_cover_mid_gfs_seamless, cloud_cover_high: hourly.cloud_cover_high_gfs_seamless, precipitation: hourly.precipitation_gfs_seamless } })) };
assert.deepEqual(M.build(S, bare, now).sources.models, ['meteofrance_seamless']);
const dh = M.hoursOf(S, pl.days), dir = { run: 'x', rows: Object.fromEntries(dh.map(t => [t, { low: pl.points.map(() => 0), mid: pl.points.map(() => 0), high: pl.points.map(() => 40) }])) };
const dr = M.build(S, { plan: pl, forecast: null, air: null, met: null, direct: { icon_seamless: dir, ukmo_seamless: dir, ecmwf_aifs: dir, ecmwf_ifs025: dir } }, now);
assert(dr.sites.every(s => s.days.every(d => d.models.length === 4 && d.vivid > 10 && d.models[0].kinds.length === 8 && d.path.length === 3)));   // models read directly, no Open-Meteo
const none = M.build(S, { plan: pl, forecast: pl.points.map(() => ({})), air: null, met: null }, now);
assert.equal(none.sites[0].days[0].kinds, null);
const length = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
assert(S.every(s => window.CLIMATE[s.id] && window.CLIMATE[s.id].length === 12 && window.CLIMATE[s.id].every((m, i) => m.length === 9 && Math.abs(sum(m.slice(0, 8)) - length[i]) < .5)));
// The photographs: every file is there, and each row has a kind, a date and chances that add up.
require('./photos.js'); require('./climate.js'); const fs = require('fs'), P = window.PHOTOS;
assert(P.length > 100 && fs.readdirSync(__dirname + '/photos').length === P.length);
P.forEach(([kind, area, date, by, p], i) => assert(M.KINDS[kind] && ['CA', 'NE', 'NJ'].includes(area) && /^202[56]-\d\d-\d\d$/.test(date) && (by === 0 || by === 1) && p.length === 8 && Math.abs(sum(p) - 1000) < 5 && fs.existsSync(`${__dirname}/photos/${i}.webp`), 'photo ' + i));
M.KINDS.forEach((k, i) => assert(P.filter(p => p[0] === i).length >= 4, 'too few photos of ' + k));
// Every locality (tools/towns.py) and the satellite's pixels (tools/clear.json).
const T = require('./towns.js'), twice = l => l.filter((x, i) => l.indexOf(x) !== i), px = require('./tools/clear.json');
assert(T.length > 1100); assert.deepEqual(twice(T.map(t => t[0])), []); assert.deepEqual(twice([...T.map(t => t[1]), ...S.filter(s => s.kind === 'יישוב').map(s => s.name)]), []);
for (const [code, n, lat, lon, elev, line] of T) assert(code > 0 && n === n.trim() && lat > 29.4 && lat < 33.4 && lon > 34.2 && lon < 35.95 && elev > -440 && elev < 1300 && /^[0-9A-Za-z_~-]{45}$/.test(line), n);
const near = (n, lat, lon) => { const t = T.find(t => t[1] === n); assert(t && Math.hypot(t[2] - lat, t[3] - lon) < .03, n); };   // once on another place of the same name, or missing
near('טמרה', 32.85, 35.2); near('טמרה (יזרעאל)', 32.63, 35.4); near('יקיר', 32.15, 35.11); near('רומאנה', 32.79, 35.32); near('טייבה (בעמק)', 32.6, 35.44); near('עלי', 32.08, 35.28); near('שערי תקווה', 32.12, 35.03);
assert(S.every(s => s.hz.length === 61 && s.sea.length === 61 && px[s.id].length === 3 && px[s.id][2].length === 12));
// Mountains hide the sun, they do not turn the way its light comes from; and a place may have its own first azimuth.
const tiberias = S.find(s => s.name === 'טבריה'), flat = { ...tiberias, hz: Array(61).fill(0) }, ways = [tiberias, flat].map(s => { const p = M.plan([s], now); return p.path[0].map(i => p.points[i]); });
assert(M.sunsetOf(tiberias, '2026-12-31').official - M.sunsetOf(tiberias, '2026-12-31').seen > 60 * 60e3); assert.deepEqual(ways[0], ways[1]);
assert.equal(M.horizonAt({ ...tiberias, hz: tiberias.hz.slice(3), from: 216 }, 241), M.horizonAt(tiberias, 241));
assert(M.overhead({ models: [{ id: 'ecmwf_aifs', mid: 0, high: .9 }, { id: 'gfs_seamless', mid: .1, high: 0 }] }) && !M.overhead({ models: [{ id: 'ecmwf_aifs', mid: .4, high: .4 }, { id: 'metno', mid: 1, high: 0 }] }));
console.log('ok,', pl.points.length, 'forecast points');
// Places that close before the sunset are never recommended, and every region still has one that is open.
{
  const { gate } = require('./hours.js'), SPOTS = require('./spots.js'), is = (id, date) => gate(id, date, M.sunsetOf(site(id), date).official);
  for (const id of ['nimrod', 'achziv', 'masada', 'bental', 'muhraka', 'rosh-hanikra']) for (const d of ['2027-01-01', '2027-04-15', '2027-06-21', '2027-10-20', '2027-12-10']) assert(is(id, d).shut, id + ' ' + d);
  assert(is('ashkelon', '2027-01-01').shut && !is('ashkelon', '2027-07-01').shut && !is('sde-boker', '2027-01-01').shut && is('jaffa', '2027-01-01') === null);
  assert.equal(hm(is('nimrod', '2027-01-01').at), '15:00:00'); assert.equal(hm(is('nimrod', '2027-01-02').at), '16:00:00'); assert.equal(hm(is('nimrod', '2027-07-01').at), '17:00:00');
  const all = S.filter(s => s.kind !== 'יישוב'), left = new Set([...all.filter(s => !is(s.id, '2027-01-01')?.shut).map(s => s.region), ...SPOTS.map(r => r[7])]);
  for (const s of all) assert(left.has(s.region) || s.region === 'שרון וכרמל', 'no open place in ' + s.region);
  for (const r of SPOTS) assert(r[5].length === 45 && !S.some(s => s.id === 'c' + r[0]));
}
