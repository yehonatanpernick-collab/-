// node tools/bake_twigs.cjs <base url of gazelle/> <url of leaf cut-outs> <out dir> [ids,comma,separated]   (needs playwright)
const { chromium } = require('playwright'), fs = require('fs'); const [, , base, cut, out, only] = process.argv;
(async () => { const b = await chromium.launch(), p = await b.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log('LOG', m.text())); await p.goto(`${base}/tools/bake_twigs.html?cut=${encodeURIComponent(cut)}`); await p.waitForFunction(() => window.ready, null, { timeout: 20000 });
  const L = await p.evaluate(() => LIST); fs.mkdirSync(out, { recursive: true });
  for (let i = 0; i < L.length; i++) { if (only && !only.split(',').includes(L[i][0])) continue; for (const f of L[i][1] ? [0, 1] : [0]) { const o = await p.evaluate(([i, f]) => bake(i, f), [i, f]); for (const k of 'cnd') fs.writeFileSync(`${out}/${f ? L[i][3] : L[i][2]}_${k}.png`, Buffer.from(o[k].split(',')[1], 'base64')); console.log(L[i][0], f, o.tri, o.f.toFixed(2)); } }
  await b.close(); })();
