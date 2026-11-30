// מסמן נקודות "מאומתות" ב-data/occ.json (גאופיטים) וב-data/mocc.json (יונקים): איבר 7 (p[6]) = 1.
// מאומת = תצפית ברמת מחקר ב-iNaturalist (לפחות שני מזהים מסכימים), או דוגמה באוסף (h). נקודות אחרות נשארות רגילות, לא נמחק דבר.
// הרצה: node tools/fetch-verified.mjs geo|mam
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
const run = promisify(execFile);
const kind = process.argv[2] === 'mam' ? 'mam' : 'geo';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIST = kind === 'mam' ? (await import(path.join(root, 'data', 'mammals.js'))).MAMMALS : (await import(path.join(root, 'data', 'species.js'))).SPECIES;
const file = path.join(root, 'data', kind === 'mam' ? 'mocc.json' : 'occ.json');
const occ = JSON.parse(fs.readFileSync(file, 'utf8'));
const src = fs.readFileSync(path.join(root, 'tools', 'fetch-occurrences.mjs'), 'utf8');
const ALIAS = eval('(' + src.match(/const ALIAS = (\{.*?\});/s)[1] + ')');
const QUERY = kind === 'mam' ? eval('(' + fs.readFileSync(path.join(root, 'tools', 'fetch-mocc.mjs'), 'utf8').match(/const QUERY = (\{[\s\S]*?\n\});/)[1] + ')') : {};
const INAT_ID = { anafei: 1077391, tulauc: 860616, ROMPET: 1191474 };
const UA = 'geophytes-app/1.0 (personal field checklist)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJson(url) {
  for (let i = 0; i < 5; i++) {
    try {
      const { stdout } = await run('curl', ['-sS', '-L', '-m', '60', '-A', UA, '-w', '\n%{http_code}', url], { maxBuffer: 80e6 });
      const k = stdout.lastIndexOf('\n'); const code = stdout.slice(k + 1).trim();
      if (code === '429' || code.startsWith('5')) { await sleep(5000 * (i + 1)); continue; }
      if (code !== '200') return null;
      return JSON.parse(stdout.slice(0, k));
    } catch { await sleep(2000); }
  }
  return null;
}
const names = (sp) => {
  if (QUERY[sp.c]) return [...new Set(QUERY[sp.c])];
  const p = sp.la.replace(/[×]/g, ' ').replace(/\b(aff\.|var\.|subsp\.|sp\. nov\.)/g, ' ').split(/\s+/).filter(Boolean);
  const n = p.slice(0, 2).join(' ');
  return [...new Set([n, ALIAS[n], p.slice(0, 3).join(' ')].filter(Boolean))];
};
const key = (lat, lon, general) => (general ? `x${lat.toFixed(2)},${lon.toFixed(2)}` : `${lat.toFixed(4)},${lon.toFixed(4)}`);
const pkey = (p) => (p[4] === 'x' ? `x${p[0].toFixed(2)},${p[1].toFixed(2)}` : `${p[0].toFixed(4)},${p[1].toFixed(4)}`);
async function one(sp) {
  const ok = new Set();
  const ids = new Set(INAT_ID[sp.c] ? [INAT_ID[sp.c]] : []);
  if (!ids.size) for (const n of names(sp).slice(0, 3)) {
    const res = (await getJson(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(n)}&per_page=5&all_names=true${kind === 'mam' ? '&taxon_id=40151' : ''}`))?.results || [];
    const hit = res.find((t) => t.name.toLowerCase() === n.toLowerCase() || (t.matched_term || '').toLowerCase() === n.toLowerCase());
    if (hit) ids.add(hit.id);
  }
  for (const id of ids) {
    let above = 0;
    for (let page = 0; page < 20; page++) {
      const j = await getJson(`https://api.inaturalist.org/v1/observations?taxon_id=${id}&nelat=33.5&nelng=36.0&swlat=29.3&swlng=34.0&per_page=200&order_by=id&order=asc&id_above=${above}&quality_grade=research&verifiable=true`);
      const list = j?.results || [];
      for (const ob of list) {
        above = Math.max(above, ob.id);
        if (!ob.geojson?.coordinates) continue;
        const [lon, lat] = ob.geojson.coordinates;
        const unc = ob.obscured ? Math.max(ob.public_positional_accuracy || 0, 20000) : (ob.positional_accuracy || 0);
        ok.add(key(lat, lon, unc > 5000));
      }
      if (list.length < 200) break; await sleep(700);
    }
  }
  let n = 0;
  for (const p of occ[sp.c] || []) { p[6] = (p[4] === 'h' || ok.has(pkey(p))) ? 1 : 0; if (p[6]) n++; }
  return n;
}
let i = 0, done = 0, v = 0, all = 0;
async function worker() {
  while (i < LIST.length) {
    const sp = LIST[i++];
    let n = 0; try { n = await one(sp); } catch (e) { console.log('ERR', sp.c, e.message); }
    v += n; all += (occ[sp.c] || []).length;
    if (++done % 20 === 0) { fs.writeFileSync(file, JSON.stringify(occ)); console.log(done, 'verified', v, 'of', all); }
  }
}
await Promise.all([worker(), worker()]);
fs.writeFileSync(file, JSON.stringify(occ));
console.log('DONE', kind, 'verified', v, 'of', all, `(${((v / all) * 100).toFixed(1)}%)`);
