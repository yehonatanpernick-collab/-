// All sound is synthesised live: engine harmonics follow rpm and load, plus wind, tyres, jets, propellers and impacts.
export class Sound {
  constructor() { this.vol = .7; this.ok = false; }
  start() {
    if (this.ok) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(); this.ok = true;
    this.out = c.createGain(); this.out.gain.value = this.vol; const cp = c.createDynamicsCompressor(); cp.threshold.value = -16; cp.ratio.value = 5; this.out.connect(cp).connect(c.destination);
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * .55 + w * .45; d[i] = b * 1.4; } this.nb = n;
    const noise = (type, f, q) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const F = c.createBiquadFilter(); F.type = type; F.frequency.value = f; F.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(F).connect(g).connect(this.out); s.start(); return { F, g, s }; };
    this.wind = noise('bandpass', 500, .4); this.tyre = noise('bandpass', 1900, 5); this.jet = noise('lowpass', 600, .6); this.hiss = noise('bandpass', 3200, 1.5); this.road = noise('lowpass', 180, .5); this.rain = noise('highpass', 2600, .3);
    // engine: a custom waveform per cylinder layout -> drive -> filter
    this.eg = c.createGain(); this.eg.gain.value = 0; this.ef = c.createBiquadFilter(); this.ef.type = 'lowpass'; this.ef.Q.value = 1.1; const sh = c.createWaveShaper(), k = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; k[i] = Math.tanh(x * 2.6); } sh.curve = k; this.sh = sh; sh.connect(this.ef).connect(this.eg).connect(this.out);
    this.os = [0, 1, 2].map(() => { const o = c.createOscillator(), g = c.createGain(); g.gain.value = .3; o.connect(g).connect(sh); o.start(); return { o, g }; });
    this.am = c.createOscillator(); this.ag = c.createGain(); this.ag.gain.value = .18; this.am.connect(this.ag).connect(this.os[0].g.gain); this.am.start(); this.whine = c.createOscillator(); this.whine.type = 'triangle'; this.wg = c.createGain(); this.wg.gain.value = 0; this.whine.connect(this.wg).connect(this.out); this.whine.start(); this.spec && this.set(this.spec);
  }
  set(s) { this.spec = s; if (!this.ok) return; const cyl = s.type === 'plane' ? 12 : s.cyl, N = 24, re = new Float32Array(N), im = new Float32Array(N); for (let i = 1; i < N; i++) { const odd = i % 2; im[i] = (1 / i ** (cyl > 8 ? .85 : 1.05)) * (cyl <= 2 ? (odd ? 1 : .75) : cyl === 8 && s.land?.includes('ארצות') ? (i % 4 === 1 ? 1 : .45) : odd ? .8 : .6); re[i] = im[i] * (i % 3 ? .2 : -.5); } const w = this.c.createPeriodicWave(re, im); this.os.forEach(o => o.o.setPeriodicWave(w)); }
  mute(v) { if (this.ok) this.out.gain.setTargetAtTime(v ? 0 : this.vol, this.c.currentTime, .08); }
  p(a, v, t = .05) { a.setTargetAtTime(v, this.c.currentTime, t); }
  update(v, wet, inside) {
    if (!this.ok || !v) return; const s = v.s, sp = v.speed, k = Math.min(1, sp / 90);
    this.p(this.wind.g.gain, k * k * .5 + (s.type === 'plane' ? k * .1 : 0)); this.p(this.wind.F.frequency, 300 + sp * 9); this.p(this.rain.g.gain, wet ? .05 : 0);
    if (s.type === 'plane') {
      const t = v.rpm; for (const x of [this.tyre, this.road]) this.p(x.g.gain, 0); if (v.ground) this.p(this.road.g.gain, Math.min(.4, sp / 120));
      if (s.N) { this.p(this.eg.gain, 0); this.p(this.jet.g.gain, .12 + t * .55 + (v.thr > .9 && s.jet === 2 ? .45 : 0)); this.p(this.jet.F.frequency, 220 + t * 900); this.p(this.hiss.g.gain, .02 + t * .06); this.p(this.whine.frequency, 900 + t * 2600, .2); this.p(this.wg.gain, .006 + t * .012); }
      else { this.p(this.jet.g.gain, .03); this.p(this.hiss.g.gain, 0); this.p(this.wg.gain, 0); const f = 28 + t * 62; this.os.forEach((o, i) => { this.p(o.o.frequency, f * [1, 2.01, .5][i]); this.p(o.g.gain, [.34, .16, .3][i]); }); this.p(this.am.frequency, f * .5); this.p(this.ef.frequency, 500 + t * 1500); this.p(this.eg.gain, .16 + t * .2); }
      return;
    }
    for (const x of [this.jet, this.hiss]) this.p(x.g.gain, 0); const rp = Math.max(.1, v.rpm) * s.red, f = rp / 60 * s.cyl / 2 / (s.cyl > 8 ? 2 : 1), ld = v.in.thr;
    this.os.forEach((o, i) => { this.p(o.o.frequency, f * [1, .5, 1.5][i], .025); this.p(o.g.gain, [.32, .34, .07 + ld * .1][i]); }); this.p(this.am.frequency, f / Math.max(2, s.cyl / 2)); this.p(this.ef.frequency, 350 + v.rpm * 2600 + ld * 2200); this.p(this.eg.gain, (.085 + ld * .14 + v.rpm * .06) * (s.cyl === 1 ? 1.2 : 1));
    this.p(this.whine.frequency, 400 + v.rpm * 3000); this.p(this.wg.gain, s.cyl >= 8 && ld ? .004 : 0); this.p(this.tyre.g.gain, v.off ? 0 : Math.min(.3, v.slip * .34) * (wet ? .4 : 1)); this.p(this.tyre.F.frequency, 1300 + Math.min(900, sp * 20)); this.p(this.road.g.gain, Math.min(.5, sp / 90) * (v.off ? 1.5 : .6) * (v.air > .1 ? 0 : 1));
  }
  burst(t, f, d, g) { if (!this.ok) return; const c = this.c, s = c.createBufferSource(); s.buffer = this.nb; const F = c.createBiquadFilter(); F.type = t; F.frequency.setValueAtTime(f, c.currentTime); F.frequency.exponentialRampToValueAtTime(Math.max(40, f * .15), c.currentTime + d); const G = c.createGain(); G.gain.setValueAtTime(g, c.currentTime); G.gain.exponentialRampToValueAtTime(.001, c.currentTime + d); s.connect(F).connect(G).connect(this.out); s.start(0, Math.random()); s.stop(c.currentTime + d); }
  hit(e) { this.burst('lowpass', 900, .35, Math.min(1.4, e / 12)); } boom() { this.burst('lowpass', 500, 2.6, 2.2); this.burst('bandpass', 1400, .8, 1); } squeal() { this.burst('bandpass', 2300, .35, .5); }
  note(fs, d = .12, g = .12) { if (!this.ok) return; fs.forEach((f, i) => { const c = this.c, o = c.createOscillator(), G = c.createGain(), t = c.currentTime + i * d; o.type = 'triangle'; o.frequency.value = f; G.gain.setValueAtTime(0, t); G.gain.linearRampToValueAtTime(g, t + .01); G.gain.exponentialRampToValueAtTime(.001, t + d * 2.4); o.connect(G).connect(this.out); o.start(t); o.stop(t + d * 2.5); }); }
}
