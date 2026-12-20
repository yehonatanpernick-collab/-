// Smoke test for the 3D gym app. Usage:
//   node gym3d/test.mjs                 (loads three.js from cdnjs)
//   THREE_LOCAL=/path/three.min.js node gym3d/test.mjs   (offline: serve three r128 from a local file)
// Writes screenshots next to this file's folder in ./shots (git-ignored).
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(import.meta.url)('playwright');
const shots = path.join(dir, 'shots');
fs.mkdirSync(shots, { recursive: true });
let failures = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failures++; };

const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
for (const vp of [{ width: 1280, height: 860, name: 'desktop' }, { width: 390, height: 844, name: 'phone' }]) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  if (process.env.THREE_LOCAL) {
    await page.route('**/three.min.js', r => r.fulfill({ body: fs.readFileSync(process.env.THREE_LOCAL), contentType: 'application/javascript' }));
  }
  await page.route('**/fonts.googleapis.com/**', r => r.abort());
  await page.goto('file://' + path.join(dir, 'index.html'));
  await page.waitForSelector('#tags .bd', { timeout: 20000, state: 'attached' });
  ok(await page.$('#load3d') === null, `${vp.name}: 3D scene built`);
  ok((await page.$$('#tags .bd')).length === 20, `${vp.name}: 20 machine badges`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(shots, `${vp.name}-empty.png`) });

  // open a machine from the list ("במכונה") and add an exercise
  await page.click('#exercises [data-act="goto"][data-m="bench"]');
  await page.waitForSelector('#panel.open');
  await page.click('#panel [data-act="add"]');
  ok(await page.$eval('#tags .bd[data-m="bench"]', el => !el.classList.contains('ghost')), `${vp.name}: badge filled after adding`);
  const before = await page.$eval('#tags .bd[data-m="bench"] .ring b', el => el.textContent);
  await page.click('#panel [data-act="w+"]');
  await page.click('#panel [data-act="s+"]');
  const after = await page.$eval('#tags .bd[data-m="bench"] .ring b', el => el.textContent);
  const sr = await page.$eval('#tags .bd[data-m="bench"] .ring s', el => el.textContent);
  ok(before === '60' && after === '62.5' && sr === '5×8', `${vp.name}: steppers update the circle (${before}→${after}, ${sr})`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: path.join(shots, `${vp.name}-panel.png`) });
  await page.click('#panel [data-act="close"]');

  // template, plan, workout, progress
  await page.click('#plan [data-act="tpl"][data-id="ppl"]');
  ok(await page.$eval('#fEx', el => el.textContent) === '18', `${vp.name}: PPL template loads 18 exercises`);
  await page.click('[data-act="undo"]#undoBtn');
  ok(await page.$eval('#fEx', el => el.textContent) === '1', `${vp.name}: undo restores previous plan`);
  await page.click('#plan [data-act="tpl"][data-id="ppl"]');
  await page.click('#workout [data-act="start"]');
  for (let i = 0; i < 4; i++) await page.click('#workout .set:not(.on)');
  ok(await page.$eval('#rest', el => el.classList.contains('on')), `${vp.name}: rest timer starts after a set`);
  await page.click('#workout [data-act="finish"]');
  ok(await page.$eval('#fLog', el => el.textContent) === '1', `${vp.name}: workout saved to log`);
  ok(await page.$$eval('#plan .pr', els => els.length) >= 1, `${vp.name}: progression suggestion shown`);
  ok(await page.$$eval('#prs tbody tr', els => els.length) >= 1, `${vp.name}: personal records table filled`);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gym3d.v1')).log.length);
  ok(saved === 1, `${vp.name}: state saved locally`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${vp.name}: no sideways scroll`);

  // walk with keyboard
  await page.evaluate(() => scrollTo(0, 0));
  await page.click('#cv', { position: { x: 30, y: vp.height * 0.5 } }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(shots, `${vp.name}-plan.png`) });
  await page.screenshot({ path: path.join(shots, `${vp.name}-full.png`), fullPage: true });
  ok(errors.length === 0, `${vp.name}: no script errors ${errors.join(' | ')}`);
  await page.close();
}
await browser.close();
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
