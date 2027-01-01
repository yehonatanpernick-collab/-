// node sunset/snapshot.js  ->  writes snapshot.json with the current real forecast.
const fs = require('fs'), path = require('path'), { spawn, spawnSync } = require('child_process');
globalThis.FETCH_HEADERS = { 'User-Agent': 'sunset-map/1.0' };   // api.met.no refuses requests without one
globalThis.FETCH_AGAIN = 60e3;
const M = require('./model.js'), S = require('./sites.js'), { gate } = require('./hours.js');
const short = (k, v) => typeof v !== 'number' || Number.isInteger(v) ? v : v > 1e9 ? Math.round(v) : +v.toFixed(3);
const file = path.join(__dirname, 'recent.json'), readRecent = () => { try { return JSON.parse(fs.readFileSync(file)); } catch { return {}; } };
// The evenings that were not checked yet, against the satellite (tools/check.py). It runs beside the forecast, and nothing in it can stop the update.
const lookBack = () => new Promise(done => {
  const hour = date => Math.round(M.down({ lat: 32, lon: 35 }, date, 1.5) / 3600e3) * 3600e3, all = readRecent();
  const todo = Object.keys(all).filter(d => !all[d].check && Object.keys(all[d].sites).length && hour(d) + 2 * 3600e3 < Date.now()); if (!todo.length) return done({});
  const p = spawn('python3', [path.join(__dirname, 'tools/check.py'), ...todo.map(d => new Date(hour(d)).toISOString().slice(0, 13))], { stdio: ['ignore', 'pipe', 'inherit'], timeout: 60e3 }); let out = '';
  p.stdout.on('data', d => out += d); p.on('error', () => done({})); p.on('close', () => { try { done(JSON.parse(out)); } catch { done({}); } });
});
function score(day, seen) {                                  // said: cloud in the forecast, saw: cloud in the picture, right: the same answer, of: places
  const s = { seen, said: 0, saw: 0, right: 0, of: 0 };
  for (const [id, d] of Object.entries(day.sites)) if (seen[id] != null) { const a = M.overhead(d), b = seen[id] > M.SEEN; s.said += a; s.saw += b; s.right += a === b; s.of++; }
  return s.of ? s : undefined;
}
// The forecast each evening had, kept a few days: a report of what the sunset was like is only useful next to what was predicted.
// Of older evenings only the result of the check stays.
function keepToday(r, seen = {}) {
  const old = readRecent(); for (const d in seen) if (old[d]) old[d].check = score(old[d], seen[d]);
  const date = M.localDate(r.made), i = r.days.indexOf(date);
  const keep = ({ official, dusk, kinds, vivid, aod, path, models }) => ({ official, dusk, kinds, vivid, aod, path, models });
  if (i >= 0 && r.made < r.sites[0].days[i].official) old[date] = { made: r.made, sites: Object.fromEntries(r.sites.filter(s => s.days[i].kinds).map(s => [s.id, keep(s.days[i])])) };
  const all = Object.entries(old).sort(), brief = ([d, { made, check }]) => { const { seen, ...rest } = check; return [d, { made, sites: {}, check: rest }]; };
  fs.writeFileSync(file, JSON.stringify(Object.fromEntries([...all.slice(0, -4).filter(x => x[1].check).slice(-60).map(brief), ...all.slice(-4)]), short));
}
if (process.argv[2] === '--keep') lookBack().then(seen => keepToday(JSON.parse(fs.readFileSync(path.join(__dirname, 'snapshot.json'))), seen)); else   // only recent.json again
(async () => {
  const now = Date.now(), pl = M.plan(S, now), past = lookBack();
  const py = spawnSync('python3', [path.join(__dirname, 'tools/models.py')], { input: JSON.stringify({ points: pl.points, hours: M.hoursOf(S, pl.days) }), maxBuffer: 1e8, timeout: 400e3, stdio: ['pipe', 'pipe', 'inherit'] });
  let direct = null; try { direct = JSON.parse(py.stdout); } catch { console.log('direct models: none'); }
  if (direct && !Object.keys(direct).length) direct = null;
  const raw = await M.fetchAll(S, now, (...a) => console.log(...a), direct);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(raw));
  const r = M.build(S, raw, now);
  // Never replace a cross-checked forecast with a thin one.
  if (r.sources.models.length < 3) throw new Error('only ' + r.sources.models.length + ' models, keeping the old snapshot');
  fs.writeFileSync(path.join(__dirname, 'snapshot.json'), JSON.stringify(r, short));
  keepToday(r, await past);
  console.log(r.sources, r.runs); for (const [d, { check: c }] of Object.entries(readRecent())) if (c) console.log(`${d}: cloud forecast right at ${c.right} of ${c.of} places (said ${c.said}, seen ${c.saw})`);
  // For each day: which names lead at how many of the 68 places, the likeliest place for every name, and the most vivid ones.
  const names = Object.keys(M.NAMES), odds = (d, n) => M.NAMES[n].reduce((a, k) => a + d.kinds[k], 0), lead = d => names.reduce((a, n) => odds(d, n) > odds(d, a) ? n : a);
  r.days.forEach((date, i) => {
    const all = r.sites.filter(s => s.days[i].kinds), views = all.filter(s => !/^t\d/.test(s.id) && !gate(s.id, date, s.days[i].official)?.shut), top = f => views.reduce((a, s) => f(s.days[i]) > f(a.days[i]) ? s : a);
    console.log(date, 'leading:', names.map(n => [n, all.filter(s => lead(s.days[i]) === n).length]).filter(x => x[1]).map(x => x.join(' ')).join(', '),
      '| best:', names.slice(0, 5).map(n => { const s = top(d => odds(d, n)); return `${n} ${odds(s.days[i], n).toFixed(0)}% ${s.id}`; }).join(', '), '| most vivid', (s => { const d = s.days[i], n = lead(d), hm = t => new Date(t).toLocaleTimeString('en-GB', { timeZone: M.TZ, hour: '2-digit', minute: '2-digit' }); return `${d.vivid.toFixed(0)}% ${s.id}: ${n} ${odds(d, n).toFixed(0)}%, ${M.glow(S.find(x => x.id === s.id), date, n).map(hm).join(' to ')}`; })(top(d => d.vivid)));
  });
})().catch(e => { console.error('failed:', e.message, e.cause || ''); process.exit(1); });
