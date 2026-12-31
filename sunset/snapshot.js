// node sunset/snapshot.js  ->  writes snapshot.json with the current real forecast.
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
globalThis.FETCH_HEADERS = { 'User-Agent': 'sunset-map/1.0' };   // api.met.no refuses requests without one
const M = require('./model.js'), S = require('./sites.js');
// The forecast each evening had, kept a few days: a report "was it red" is only useful next to what was predicted.
function keepToday(r) {
  const file = path.join(__dirname, 'recent.json'), n = v => typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(3) : v;
  let old = {}; try { old = JSON.parse(fs.readFileSync(file)); } catch {}
  const date = M.localDate(r.made), i = r.days.indexOf(date);
  if (i >= 0 && r.made < r.sites[0].days[i].official) old[date] = { made: r.made, sites: Object.fromEntries(r.sites.filter(s => s.days[i].score != null).map(s => { const { redFrom, redMid, score, conf, aod, models } = s.days[i]; return [s.id, { redFrom, redMid, score, conf, aod, models: models.map(({ name, w, highShare, ...m }) => m) }]; })) };
  fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(old).sort().slice(-4)), (k, v) => n(v)));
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
  fs.writeFileSync(path.join(__dirname, 'snapshot.json'), JSON.stringify(r, (k, v) => typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(3) : v));
  keepToday(r);
  console.log(r.sources, r.runs);
  r.days.forEach((d, i) => { const t = r.sites.filter(s => !/^t\d/.test(s.id) && s.days[i].score != null).sort((a, b) => b.days[i].rank - a.days[i].rank); console.log(d, t.slice(0, 4).map(s => `${s.id} ${s.days[i].score.toFixed(0)}±${s.days[i].spread.toFixed(0)}`).join(' | '), '... worst', t.at(-1) && t.at(-1).id, t.at(-1) && t.at(-1).days[i].score.toFixed(0)); });
})().catch(e => { console.error('failed:', e.message, e.cause || ''); process.exit(1); });
