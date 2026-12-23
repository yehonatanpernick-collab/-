// All sound is synthesised: motor, tyres, sea, traffic hum, bell, horns, chimes
export class Audio {
  constructor() { this.on = true; this.v = .8; }
  start() { if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(); this.m = c.createGain(); this.m.gain.value = this.on ? this.v : 0; const cp = c.createDynamicsCompressor(); this.m.connect(cp); cp.connect(c.destination);
    const len = c.sampleRate * 3, b = this.nb = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); let br = 0; for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; br = (br + .03 * w) / 1.03; d[i] = w * .35 + br * 3; }
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(this.m); s.start(0, Math.random() * 2); return { f: fl.frequency, g: g.gain }; }; this.wind = loop('bandpass', 500, .6); this.tyre = loop('lowpass', 420, 1.2); this.sea = loop('lowpass', 520, .3); this.city = loop('lowpass', 180, .5);
    // hub motor: two detuned saws and a whine through a low-pass
    const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900; const g = c.createGain(); g.gain.value = 0; fl.connect(g); g.connect(this.m); this.mo = [[1, 'sawtooth', .5], [1.007, 'sawtooth', .4], [6.02, 'triangle', .35]].map(([k, t, v]) => { const o = c.createOscillator(), a = c.createGain(); o.type = t; a.gain.value = v; o.connect(a); a.connect(fl); o.start(); return { k, f: o.frequency }; }); this.mg = g.gain; this.mf = fl.frequency; }
  mute(v) { this.on = !v; if (this.m) this.m.gain.setTargetAtTime(v ? 0 : this.v, this.c.currentTime, .05); }
  volume(v) { this.v = v; if (this.m && this.on) this.m.gain.setTargetAtTime(v, this.c.currentTime, .05); }
  tick(sp, power, sea, t, rough = 0) { if (!this.c) return; const n = this.c.currentTime, s = (a, v) => a.setTargetAtTime(v, n, .08); s(this.wind.g, Math.min(.34, (sp / 17) ** 2 * .3)); s(this.wind.f, 300 + sp * 60); s(this.tyre.g, Math.min(.5, sp / 17 * .30 * (1 + rough))); s(this.tyre.f, 220 + sp * 34 + rough * 300); s(this.sea.g, sea * (.16 + .12 * Math.sin(t * .75))); s(this.city.g, .42 * (1 - sea * .5)); for (const o of this.mo) s(o.f, (38 + sp * 11) * o.k); s(this.mg, sp > .2 ? .012 + power * .055 : 0); s(this.mf, 500 + power * 1500 + sp * 40); }
  noise(f, d, v, type = 'bandpass', q = 1, f2) { if (!this.c) return; const c = this.c, n = c.currentTime, s = c.createBufferSource(); s.buffer = this.nb; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, n); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, n + d); fl.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(.001, n + d); s.connect(fl); fl.connect(g); g.connect(this.m); s.start(n, Math.random() * 2, d + .05); }
  tone(f, d, v = .12, type = 'sine', w = 0, f2) { if (!this.c) return; const c = this.c, n = c.currentTime + w, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); if (f2) o.frequency.exponentialRampToValueAtTime(f2, n + d); g.gain.setValueAtTime(0, n); g.gain.linearRampToValueAtTime(v, n + .006); g.gain.exponentialRampToValueAtTime(.0008, n + d); o.connect(g); g.connect(this.m); o.start(n); o.stop(n + d + .02); }
  bell() { for (const w of [0, .13]) { this.tone(2350, .7, .10, 'sine', w); this.tone(3790, .5, .05, 'sine', w); this.tone(5480, .3, .025, 'sine', w); } }
  horn(v = 1) { for (const f of [392, 494]) { this.tone(f, .38, .07 * v, 'sawtooth'); this.tone(f, .42, .05 * v, 'square', .02); } }
  bump(v = 1) { this.tone(95, .12, .16 * v, 'sine', 0, 48); this.noise(500, .09, .12 * v); }
  crash() { this.tone(150, .25, .35, 'sine', 0, 45); this.noise(1400, .35, .5, 'bandpass', .7, 300); this.noise(4200, .2, .16, 'bandpass', 3); this.tone(1870, .3, .04, 'triangle', .05); }
  squeal() { this.tone(1650 + Math.random() * 300, .22, .025, 'sawtooth', 0, 1400); }
  whoosh() { this.noise(700, .35, .35, 'bandpass', .8, 220); }
  pickup() { [523, 659, 880].forEach((f, i) => this.tone(f, .22, .11, 'triangle', i * .07)); }
  deliver() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, .4, .12, 'triangle', i * .08)); this.tone(2093, .7, .04, 'sine', .4); }
  pulley() { for (let i = 0; i < 9; i++) this.tone(620 + (i % 2) * 90, .05, .025, 'square', i * .27); }
  fail() { [392, 330, 262].forEach((f, i) => this.tone(f, .3, .1, 'triangle', i * .14)); }
}
