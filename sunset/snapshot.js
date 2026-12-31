// node sunset/snapshot.js  ->  writes snapshot.json with the current real forecast.
const fs = require('fs'), path = require('path');
globalThis.FETCH_HEADERS = { 'User-Agent': 'sunset-map/1.0' };   // api.met.no refuses requests without one
const M = require('./model.js'), S = require('./sites.js');
(async () => {
  const now = Date.now(), raw = await M.fetchAll(S, now, (n, s) => console.log(n, s));
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(raw));
  const r = M.build(S, raw, now);
  if (!r.sources.models.length) throw new Error('no model data');
  fs.writeFileSync(path.join(__dirname, 'snapshot.json'), JSON.stringify(r, (k, v) => typeof v === 'number' && !Number.isInteger(v) ? +v.toFixed(3) : v));
  console.log(r.sources);
  r.days.forEach((d, i) => { const t = r.sites.filter(s => !/^t\d/.test(s.id) && s.days[i].score != null).sort((a, b) => b.days[i].rank - a.days[i].rank); console.log(d, t.slice(0, 4).map(s => `${s.id} ${s.days[i].score.toFixed(0)}±${s.days[i].spread.toFixed(0)}`).join(' | '), '... worst', t.at(-1) && t.at(-1).id, t.at(-1) && t.at(-1).days[i].score.toFixed(0)); });
})().catch(e => { console.error('failed:', e.message, e.cause || ''); process.exit(1); });
