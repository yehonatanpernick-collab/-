// Calibration checks against published measurements. node tools/test.js
const E = require('../engine.js'), D = require('../data.js'); let bad = 0;
const ok = (n, v, a, b) => { const p = v >= a && v <= b; if (!p) bad++; console.log(p ? 'ok  ' : 'FAIL', n, +v.toFixed(3), `[${a}..${b}]`); };
const noFire = w => { w.fire = () => {}; return w; };
const uniform = (w, o) => { for (let t = 0; t < 12; t++) w.c[t].fill(o[t] || 0); };
{ // Carmel & Kadmon: Galilee, tree cover 2 % -> 41 % in 28 years (1964-1992), wetter site, light grazing
  E.SCN._g = { human: true, rain: 690, dT: 0, fauna: 'now' }; const w = noFire(new E.World(D, '_g', 3));
  uniform(w, { 0: .02, 5: .12, 6: .15, 7: .56, 8: .15 }); while (w.year < 28) w.step(); const m = w.mean();
  ok('Galilee tree cover after 28 y', m[0] + m[1] + m[3] + m[4] + m[2], .33, .49); }
{ // Carmel: Aleppo pine stands recover 30-40 years after fire
  const w = noFire(new E.World(D, 'vanish', 3)); uniform(w, { 2: .6, 0: .08, 5: .1, 7: .1 }); for (let k = 0; k < w.n; k++) w.hit(k);
  const a = w.mean()[2]; let y = 0; while (w.mean()[2] < .3 && y < 80) { w.step(); y++; } ok('pine back to half its stand (years)', y, 15, 40); console.log('     from', a.toFixed(2)); }
{ const D2 = E.decode(D); let N = 0, S = 0; const w = new E.World(D, 'natural', 2); while (w.spin) w.step(); let a = 0, b = 0;
  for (let k = 0; k < w.n; k++) if (D2._el[k] > 550) { if (D2._no[k] > .5) { N++; a += w.c[0][k] + w.c[1][k]; } if (D2._no[k] < -.5) { S++; b += w.c[0][k] + w.c[1][k]; } }
  ok('oak cover, north minus south slopes', a / N - b / S, .04, .4);
  const m = w.mean(); ok('pine is a minute share without people (Liphschitz & Biger)', m[2] / (m[0] + m[1] + m[2] + m[3]), 0, .04);
  ok('two thirds of springs flowing today (INPA survey)', new E.World(D, 'vanish', 1).springs / 90, .5, .8);
  for (let y = 0; y < 150; y++) w.step(); ok('burned km2 per year', w.hist.reduce((s, h) => s + h.burned, 0) / w.hist.length, .2, 5);
  ok('heavy snow, once every N years', w.hist.length / w.hist.filter(h => h.snow > 5).length, 2.5, 5); }
{ let km = 0; for (const s of D.streams) for (let i = 2; i < s.p.length; i += 2) km += Math.hypot(s.p[i] - s.p[i - 2], s.p[i + 1] - s.p[i - 1]) * D.cell / 1000; console.log('stream network km', km | 0); }
process.exit(bad ? 1 : 0);
