// node sunset/snapshot.js  ->  writes snapshot.json with the current real forecast.
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
globalThis.FETCH_HEADERS = { 'User-Agent': 'sunset-map/1.0' };   // api.met.no refuses requests without one
const M = require('./model.js'), S = require('./sites.js');
const short = (k, v) => typeof v !== 'number' || Number.isInteger(v) ? v : v > 1e9 ? Math.round(v) : +v.toFixed(3);
// The forecast each evening had, kept a few days: a report "was it red" is only useful next to what was predicted.
function keepToday(r) {
  const file = path.join(__dirname, 'recent.json');
  let old = {}; try { old = JSON.parse(fs.readFileSync(file)); } catch {}
  const date = M.localDate(r.made), i = r.days.indexOf(date);
  if (i >= 0 && r.made < r.sites[0].days[i].official) old[date] = { made: r.made, sites: Object.fromEntries(r.sites.filter(s => s.days[i].score != null).map(s => { const { redFrom, redMid, score, aod, path, models } = s.days[i]; return [s.id, { redFrom, redMid, score, aod, path, models }]; })) };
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
  r.days.forEach((d, i) => { const t = r.sites.filter(s => !/^t\d/.test(s.id) && s.days[i].score != null).sort((a, b) => b.days[i].score - a.days[i].score); console.log(d, t.slice(0, 4).map(s => `${s.id} ${s.days[i].score.toFixed(0)}%`).join(' | '), '... worst', t.at(-1) && t.at(-1).id, t.at(-1) && t.at(-1).days[i].score.toFixed(0) + '%'); });
})().catch(e => { console.error('failed:', e.message, e.cause || ''); process.exit(1); });
