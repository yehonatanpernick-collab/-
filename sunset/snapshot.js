// node sunset/snapshot.js  ->  writes snapshot.json with the current real forecast.
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
globalThis.FETCH_HEADERS = { 'User-Agent': 'sunset-map/1.0' };   // api.met.no refuses requests without one
const M = require('./model.js'), S = require('./sites.js');
const short = (k, v) => typeof v !== 'number' || Number.isInteger(v) ? v : v > 1e9 ? Math.round(v) : +v.toFixed(3);
// The forecast each evening had, kept a few days: a report of what the sunset was like is only useful next to what was predicted.
function keepToday(r) {
  const file = path.join(__dirname, 'recent.json');
  let old = {}; try { old = JSON.parse(fs.readFileSync(file)); } catch {}
  const date = M.localDate(r.made), i = r.days.indexOf(date);
  const keep = ({ official, dusk, kinds, vivid, aod, path, models }) => ({ official, dusk, kinds, vivid, aod, path, models });
  if (i >= 0 && r.made < r.sites[0].days[i].official) old[date] = { made: r.made, sites: Object.fromEntries(r.sites.filter(s => s.days[i].kinds).map(s => [s.id, keep(s.days[i])])) };
  fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(old).sort().slice(-4)), short));
}
if (process.argv[2] === '--keep') { keepToday(JSON.parse(fs.readFileSync(path.join(__dirname, 'snapshot.json')))); process.exit(); }   // only rebuild recent.json
(async () => {
  const now = Date.now(), pl = M.plan(S, now);
  const py = spawnSync('python3', [path.join(__dirname, 'tools/models.py')], { input: JSON.stringify({ points: pl.points, hours: M.hoursOf(S, pl.days) }), maxBuffer: 1e8, timeout: 400e3, stdio: ['pipe', 'pipe', 'inherit'] });
  let direct = null; try { direct = JSON.parse(py.stdout); } catch { console.log('direct models: none'); }
  if (direct && !Object.keys(direct).length) direct = null;
  const raw = await M.fetchAll(S, now, (n, s) => console.log(n, s), direct);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(raw));
  const r = M.build(S, raw, now);
  // Never replace a cross-checked forecast with a thin one.
  if (r.sources.models.length < 3) throw new Error('only ' + r.sources.models.length + ' models, keeping the old snapshot');
  fs.writeFileSync(path.join(__dirname, 'snapshot.json'), JSON.stringify(r, short));
  keepToday(r);
  console.log(r.sources, r.runs);
  // For each day: which names lead at how many of the 68 places, the likeliest place for every name, and the most vivid ones.
  const names = Object.keys(M.NAMES), odds = (d, n) => M.NAMES[n].reduce((a, k) => a + d.kinds[k], 0), lead = d => names.reduce((a, n) => odds(d, n) > odds(d, a) ? n : a);
  r.days.forEach((date, i) => {
    const all = r.sites.filter(s => s.days[i].kinds), views = all.filter(s => !/^t\d/.test(s.id)), top = f => views.reduce((a, s) => f(s.days[i]) > f(a.days[i]) ? s : a);
    console.log(date, 'leading:', names.map(n => [n, all.filter(s => lead(s.days[i]) === n).length]).filter(x => x[1]).map(x => x.join(' ')).join(', '),
      '| best:', names.slice(0, 5).map(n => { const s = top(d => odds(d, n)); return `${n} ${odds(s.days[i], n).toFixed(0)}% ${s.id}`; }).join(', '), '| most vivid', (s => { const d = s.days[i], n = lead(d), hm = t => new Date(t).toLocaleTimeString('en-GB', { timeZone: M.TZ, hour: '2-digit', minute: '2-digit' }); return `${d.vivid.toFixed(0)}% ${s.id}: ${n} ${odds(d, n).toFixed(0)}%, ${M.glow(S.find(x => x.id === s.id), date, n).map(hm).join(' to ')}`; })(top(d => d.vivid)));
  });
})().catch(e => { console.error('failed:', e.message, e.cause || ''); process.exit(1); });
