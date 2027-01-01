// The quality controller (js/quality.js, Pace) against model phones: what does it settle on, how often does it change its mind, how many pictures are late.
// node pace.mjs        (numbers only, a second or two)
import { js } from './node-env.mjs'; const { Pace } = await js('quality.js'); const MIN = 3; let bad = 0;
const run = (name, { lim = 0.72, base, k, hz = 60, cap = 0, strict = 0, change = null, want = null }) => {
  let changes = 0, late = 0, n = 0, t = 0, acc = 0, seed = 1, heavy = 0, sum = 0; const log = [], v = 1 / hz, rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const e = { scale: lim, q: { scale: lim }, L: 0, setScale(s) { if (Math.abs(s - this.scale) > 1e-4) { changes += t > 30; log.push(t.toFixed(0) + ':' + s.toFixed(2) + (p.half ? 'h' : '')); } this.scale = s; }, lite(x) { this.L = x; log.push(t.toFixed(0) + ':lite' + x); changes += t > 30; } };
  const p = new Pace(e, () => { heavy++; }); let since = 0, flips = 0, was = 0;
  while (t < MIN * 60) { if (change && t > change[0]) [base, k] = change[1]; const c = (base * (1 - 0.13 * e.L) + k * e.scale ** 2) * (1 + 0.04 * Math.sin(t / 3)) * (rnd() < 0.01 ? 2 : 1) / 1000; let r = p.half ? 2 * v : v; if (p.half) while (r * 1000 < 26) r += v; if (cap) r = Math.max(r, 1 / cap); // r: the earliest refresh we would draw on
    let d; if (strict) d = Math.max(r, Math.ceil(c / v - 1e-6) * v); else { acc += Math.max(c, r); d = Math.max(Math.round(r / v), Math.round(acc / v)) * v; acc = Math.max(0, acc - d); }
    if (t > 30) { n++; late += d > r + v * 0.5; sum += e.scale; } if (p.half && !cap && d < r + v * 0.5) for (let x = v; x < d - v * 0.5; x += v) p.skip(x * 1000); t += d; if (p.half !== was) { flips += t > 30; was = p.half; } p.feed(d); }
  const f = n / (MIN * 60 - 30), l = late / n * 100, ok = (!want || want({ f, l, s: sum / n, changes, half: p.half, heavy, e })); if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'BAD ', (name + (strict ? ' (strict)' : '')).padEnd(46), p.half ? '30' : '60', 'mean scale', (sum / n).toFixed(2), 'lite', e.L, 'late', l.toFixed(0).padStart(3) + '%', 'fps', f.toFixed(0).padStart(3), 'changes after 30 s', String(changes).padStart(2), heavy ? 'asks for a lighter preset' : '', '|', log.slice(0, 10).join(' ')); };
for (const strict of [0, 1]) {
  run('fast phone (8 ms)', { base: 3, k: 10, strict, want: r => r.f > 59 && r.changes === 0 && r.s > 0.71 });
  run('just enough (15.5 ms)', { base: 6, k: 18.3, strict, want: r => r.f > 57 && r.l < 5 });
  run('a little slow (19 ms)', { base: 7, k: 23, strict, want: r => r.f > 55 && r.l < 6 && r.s > 0.55 && r.changes < (strict ? 30 : 14) });
  run('slow (26 ms)', { base: 9, k: 33, strict, want: r => r.l < 9 && r.changes < 14 });
  run('very slow (45 ms)', { base: 16, k: 56, strict, want: r => r.l < 9 && r.f > 28 && r.changes < 14 });
  run('hopeless (90 ms)', { base: 40, k: 96, strict, want: r => r.heavy === 1 });
  run('power saving, fast phone', { base: 3, k: 10, cap: 30, strict, want: r => r.s > 0.71 && r.f > 29 && r.changes === 0 });
  run('power saving, slow phone (40 ms)', { base: 14, k: 50, cap: 30, strict, want: r => r.l < 12 && r.f > 28 });
  run('120 Hz screen, fast', { lim: 0.85, base: 3, k: 5, hz: 120, strict, want: r => r.f > 100 && r.s > 0.84 });
  run('120 Hz screen, slow (45 ms)', { lim: 0.85, base: 15, k: 42, hz: 120, strict, want: r => r.f > 28 });
  run('75 Hz screen, slow (45 ms)', { lim: 0.85, base: 15, k: 42, hz: 75, strict, want: r => r.f > 28 });
  run('gets hot after a minute', { base: 5, k: 17, change: [60, [9, 30]], strict, want: r => r.l < 9 });
  run('busy first minute, then free', { base: 20, k: 50, change: [60, [4, 14]], strict, want: r => r.half === 0 });
}
console.log(bad ? bad + ' failed' : 'all fine'); process.exit(bad ? 1 : 0);
