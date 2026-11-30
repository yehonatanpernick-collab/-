// תצפיות יונקים בישראל (GBIF + iNaturalist) כולל תאריך מלא. פלט: data/mocc.json { code: [[lat, lon, year, unc, src, date], ...] }
// תת-מינים/מינים שהמאגרים לא מפרידים ביניהם (שועל, זאב, חולדים) מחולקים לפי אזור גאוגרפי – קירוב, מסומן בממשק.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { MAMMALS } = await import(path.join(root, 'data', 'mammals.js'));
const src = fs.readFileSync(path.join(root, 'tools', 'fetch-occurrences.mjs'), 'utf8');
const BORDER = eval(src.match(/const BORDER = (\[\[.*?\]\]);/s)[1]);
function inIsrael(lon, lat) { let inside = false; for (let i = 0, j = BORDER.length - 1; i < BORDER.length; j = i++) { const [xi, yi] = BORDER[i], [xj, yj] = BORDER[j]; if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside; } return inside; }
const gaza = (lat, lon) => lon < 34.6 && lat > 31.2 && lat < 31.62;
const outFile = path.join(root, 'data', 'mocc.json');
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
const QUERY = { // שם לחיפוש במאגרים כשהטקסון שלנו מוגדר אחרת
  'm-gerpy': ['Gerbillus floweri', 'Gerbillus pyramidum'], 'm-crimi': ['Nothocricetulus migratorius', 'Cricetulus migratorius'],
  'm-melca': ['Meles canescens', 'Meles meles'], 'm-spgal': ['Nannospalax ehrenbergi', 'Nannospalax galili', 'Spalax galili'],
  'm-spgol': ['Nannospalax ehrenbergi', 'Nannospalax golani', 'Spalax golani'], 'm-spcar': ['Nannospalax ehrenbergi', 'Nannospalax carmeli', 'Spalax carmeli'],
  'm-spjud': ['Nannospalax ehrenbergi', 'Nannospalax judaei', 'Spalax judaei'], 'm-vuvup': ['Vulpes vulpes'], 'm-vuvua': ['Vulpes vulpes'],
  'm-calua': ['Canis lupus'], 'm-calup': ['Canis lupus'], 'm-geran': ['Gerbillus andersoni'], 'm-gazac': ['Gazella arabica'],
  'm-acodi': ['Acomys dimidiatus', 'Acomys cahirinus'], 'm-apowi': ['Apodemus witherbyi', 'Apodemus arianus'], 'm-lepeu': ['Lepus europaeus'],
  'm-panpa': ['Panthera pardus'], 'm-acija': ['Acinonyx jubatus'], 'm-equhe': ['Equus hemionus'],
};
// חלוקה גאוגרפית לטקסונים שהמאגרים מאחדים
const SOUTH = (lat, lon) => lat < 31.25 || (lon > 35.3 && lat < 31.9);
const KEEP = {
  'm-vuvup': (lat, lon) => !SOUTH(lat, lon), 'm-vuvua': SOUTH,
  'm-calup': (lat, lon) => !SOUTH(lat, lon), 'm-calua': SOUTH,
  'm-spgol': (lat, lon) => lon > 35.62 && lat > 32.6,
  'm-spgal': (lat, lon) => lat > 32.68 && lon <= 35.62 && !(lat < 32.9 && lon < 35.15),
  'm-spcar': (lat, lon) => lat > 32.3 && lat <= 32.9 && lon < 35.45 && !(lat > 32.68 && lon >= 35.15),
  'm-spjud': (lat, lon) => lat <= 32.3,
  'm-lepeu': (lat) => lat > 31.4,
};
async function one(sp) {
  const keep = KEEP[sp.c] || (() => true);
  const seen = new Set(), pts = [];
  const add = (lat, lon, year, unc, s, date) => {
    if (typeof lat !== 'number' || !inIsrael(lon, lat) || gaza(lat, lon) || !keep(lat, lon)) return;
    const g = unc > 5000, key = g ? `x${lat.toFixed(2)},${lon.toFixed(2)}` : `${lat.toFixed(4)},${lon.toFixed(4)}`;
    if (seen.has(key)) return; seen.add(key);
    pts.push([+lat.toFixed(4), +lon.toFixed(4), year || 0, Math.round(unc || 0), g ? 'x' : s, date || '']);
  };
  const names = QUERY[sp.c] || [sp.la, sp.la.split(' ').slice(0, 2).join(' ')];
  const keys = new Set();
  for (const n of [...new Set(names)]) {
    const m = await getJson(`https://api.gbif.org/v1/species/match?kingdom=Animalia&class=Mammalia&name=${encodeURIComponent(n)}`);
    if (m?.usageKey && ['EXACT', 'FUZZY'].includes(m.matchType) && m.classKey === 359) { keys.add(m.usageKey); if (m.acceptedUsageKey) keys.add(m.acceptedUsageKey); }
  }
  for (const k of keys) {
    for (let off = 0; off < 3000; off += 300) {
      const j = await getJson(`https://api.gbif.org/v1/occurrence/search?taxonKey=${k}&hasCoordinate=true&decimalLatitude=29.3,33.5&decimalLongitude=34.0,36.0&limit=300&offset=${off}`);
      if (!j?.results) break;
      for (const r of j.results) {
        if (r.basisOfRecord === 'FOSSIL_SPECIMEN') continue;
        if ((r.issues || []).some((x) => /COUNTRY_COORDINATE_MISMATCH|ZERO_COORDINATE|PRESUMED_SWAPPED|COORDINATE_INVALID/.test(x))) continue;
        const unc = r.coordinateUncertaintyInMeters; if (unc != null && unc > 60000) continue;
        const d = /^\d{4}-\d{2}-\d{2}/.exec(r.eventDate || '')?.[0] || (r.year && r.month ? `${r.year}-${String(r.month).padStart(2, '0')}${r.day ? `-${String(r.day).padStart(2, '0')}` : ''}` : '');
        const s = r.datasetKey === '50c9509d-22c7-4a22-a47d-8c48425ef4a7' ? 'i' : /SPECIMEN/.test(r.basisOfRecord || '') ? 'h' : 'o';
        add(r.decimalLatitude, r.decimalLongitude, r.year, unc, s, d);
      }
      if (j.endOfRecords) break; await sleep(120);
    }
  }
  const ids = new Set();
  for (const n of [...new Set(names)]) {
    const res = (await getJson(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(n)}&per_page=5&all_names=true&taxon_id=40151`))?.results || [];
    const hit = res.find((t) => t.name.toLowerCase() === n.toLowerCase() || (t.matched_term || '').toLowerCase() === n.toLowerCase());
    if (hit) ids.add(hit.id);
  }
  for (const id of ids) {
    let above = 0;
    for (let page = 0; page < 20; page++) {
      const j = await getJson(`https://api.inaturalist.org/v1/observations?taxon_id=${id}&nelat=33.5&nelng=36.0&swlat=29.3&swlng=34.0&per_page=200&order_by=id&order=asc&id_above=${above}&verifiable=any&captive=false`);
      const list = j?.results || [];
      for (const ob of list) {
        above = Math.max(above, ob.id);
        if (!ob.geojson?.coordinates) continue;
        const [lon, lat] = ob.geojson.coordinates;
        const unc = ob.obscured ? Math.max(ob.public_positional_accuracy || 0, 20000) : (ob.positional_accuracy || 0);
        if (unc > 60000) continue;
        add(lat, lon, ob.observed_on ? +ob.observed_on.slice(0, 4) : 0, unc, 'i', ob.observed_on || '');
      }
      if (list.length < 200) break; await sleep(800);
    }
  }
  return pts;
}
const occ = {};
let i = 0, done = 0;
async function worker() { while (i < MAMMALS.length) { const sp = MAMMALS[i++]; try { occ[sp.c] = await one(sp); } catch (e) { console.log('ERR', sp.c, e.message); occ[sp.c] = []; } if (++done % 10 === 0) { fs.writeFileSync(outFile, JSON.stringify(occ)); console.log(done); } } }
await Promise.all([worker(), worker()]);
fs.writeFileSync(outFile, JSON.stringify(occ));
const c = Object.entries(occ).map(([k, v]) => [k, v.length]).sort((a, b) => a[1] - b[1]);
console.log('DONE total', c.reduce((a, b) => a + b[1], 0), 'zero', c.filter((x) => !x[1]).map((x) => x[0]).join(','));
