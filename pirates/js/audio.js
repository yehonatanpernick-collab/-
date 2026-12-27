// All sound is synthesised live: sea, wind, timber, guns, thunder, gulls and a slow minor-key score.
export class Audio {
  constructor() { this.on = true; this.vol = .85; this.ctx = null; this.next = 0; this.step = 0; this.mood = 0; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    let c; try { c = this.ctx = new C(); } catch { return; }
    this.out = c.createGain(); this.out.gain.value = this.on ? this.vol : 0; const cmp = c.createDynamicsCompressor(); cmp.threshold.value = -14; cmp.ratio.value = 5; this.out.connect(cmp).connect(c.destination);
    const n = this.buf = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * .97 + w * .03; d[i] = w * .35 + b * 3; }
    const rv = this.rev = c.createConvolver(), ir = c.createBuffer(2, c.sampleRate * 3.2, c.sampleRate); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); } rv.buffer = ir; const rg = c.createGain(); rg.gain.value = .32; rv.connect(rg).connect(this.out);
    const loop = (type, f, q, g) => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const a = c.createGain(); a.gain.value = g; s.connect(fl).connect(a).connect(this.out); s.start(0, Math.random() * 2); return { f: fl, g: a }; };
    this.sea = loop('lowpass', 420, .3, .22); this.wash = loop('bandpass', 1500, .4, .05); this.wind = loop('bandpass', 520, 2.2, .04); this.rain = loop('highpass', 3200, .2, 0);
    this.mus = c.createGain(); this.mus.gain.value = .3; this.mus.connect(this.out); this.mus.connect(rv);
  }
  volume(v) { this.vol = v; if (this.out) this.out.gain.setTargetAtTime(this.on ? v : 0, this.ctx.currentTime, .05); }
  toggle() { this.on = !this.on; this.volume(this.vol); return this.on; }
  suspend(p) { if (this.ctx) p ? this.ctx.suspend() : this.ctx.resume(); }
  noise(t, dur, f0, f1, g, type = 'lowpass', rev = 0) { const c = this.ctx, s = c.createBufferSource(); s.buffer = this.buf; const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); const a = c.createGain(); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(g, t + .006); a.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(a); a.connect(this.out); if (rev) a.connect(this.rev); s.start(t, Math.random() * 2, dur + .1); }
  tone(t, f0, f1, dur, g, type = 'sine', to = this.out) { const c = this.ctx, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(8, f1), t + dur); a.gain.setValueAtTime(.0001, t); a.gain.exponentialRampToValueAtTime(g, t + .008); a.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(a).connect(to); o.start(t); o.stop(t + dur + .05); }
  get ok() { return this.ctx && this.ctx.state === 'running' && this.on; }
  cannon(d = 0) { if (!this.ok) return; const t = this.ctx.currentTime + Math.min(1.2, d / 340), g = Math.min(1, 40 / (40 + d)); this.noise(t, .09, 6000, 900, .8 * g, 'lowpass'); this.noise(t, 1.5, 900, 60, 1.1 * g, 'lowpass', 1); this.tone(t, 120, 28, .55, 1.0 * g); }
  hit(d = 0) { if (!this.ok) return; const t = this.ctx.currentTime, g = Math.min(1, 50 / (50 + d)); this.noise(t, .35, 2600, 240, .7 * g, 'bandpass', 1); this.tone(t, 170, 50, .2, .5 * g, 'triangle'); for (let i = 0; i < 4; i++) this.noise(t + .04 + Math.random() * .3, .06, 3200, 1100, .3 * g, 'bandpass'); }
  splash(d = 0) { if (!this.ok) return; this.noise(this.ctx.currentTime, .9, 1700, 380, .32 * Math.min(1, 40 / (40 + d)), 'lowpass'); }
  boom(d = 0) { if (!this.ok) return; const t = this.ctx.currentTime, g = Math.min(1, 90 / (90 + d)); this.noise(t, 3.2, 1400, 45, 1.4 * g, 'lowpass', 1); this.tone(t, 85, 20, 1.3, 1.1 * g); }
  thunder(d) { if (!this.ok) return; const t = this.ctx.currentTime + Math.min(3, d / 900); this.noise(t, .5, 2600, 300, .4, 'lowpass', 1); for (let i = 0; i < 4; i++) this.noise(t + i * .4 + Math.random() * .3, 2.4, 260, 45, .75 - i * .13, 'lowpass', 1); }
  coin() { if (!this.ok) return; const t = this.ctx.currentTime; for (let i = 0; i < 5; i++) { const f = 2100 + Math.random() * 2300; this.tone(t + i * .055, f, f * .99, .3, .07); this.tone(t + i * .055, f * 1.51, f * 1.5, .18, .035); } }
  creak() { if (!this.ok) return; const t = this.ctx.currentTime, f = 90 + Math.random() * 120; this.tone(t, f, f * (1.1 + Math.random() * .4), .35 + Math.random() * .4, .018, 'sawtooth', this.rev); }
  gull() { if (!this.ok) return; const t = this.ctx.currentTime, n = 2 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) { this.tone(t + i * .3, 1500, 900, .24, .035, 'sawtooth', this.rev); } }
  sword() { if (!this.ok) return; const t = this.ctx.currentTime; for (let i = 0; i < 3; i++) { const f = 2600 + Math.random() * 1800; this.tone(t + i * .13, f, f * .97, .35, .06, 'triangle'); this.noise(t + i * .13, .05, 7000, 4000, .2, 'highpass'); } }
  bell() { if (!this.ok) return; const t = this.ctx.currentTime; for (const [m, g] of [[1, .16], [2.76, .08], [5.4, .04]]) this.tone(t, 620 * m, 618 * m, 2.2 / Math.sqrt(m), g); }
  horn() { if (!this.ok) return; const t = this.ctx.currentTime; for (const f of [73, 110, 146.8]) this.note(t, f, 2.6, .16, 420); }
  note(t, f, dur, g, cut = 900, type = 'sawtooth') { const c = this.ctx, fl = c.createBiquadFilter(), a = c.createGain(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(cut * .5, t); fl.frequency.linearRampToValueAtTime(cut, t + dur * .3); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + Math.min(.25, dur * .3)); a.gain.setTargetAtTime(0, t + dur * .75, dur * .16); for (const q of [-4, 5]) { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = q; o.connect(fl); o.start(t); o.stop(t + dur * 1.7); } fl.connect(a).connect(this.mus); }
  pluck(t, f, g) { this.tone(t, f, f * .998, 1.1, g, 'triangle', this.mus); this.tone(t, f * 2, f * 2, .5, g * .35, 'sine', this.mus); }
  drum(t, g) { this.tone(t, 95, 42, .32, g, 'sine', this.mus); this.noise(t, .07, 900, 200, g * .3); }
  // 6/8 in D minor; battle doubles the drums and brings in low strings
  music(battle) {
    if (!this.ok) return; const c = this.ctx, S = battle ? .155 : .235; if (this.next < c.currentTime) this.next = c.currentTime + .05;
    while (this.next < c.currentTime + .35) {
      const s = this.step++, bar = (s / 6 | 0) % 16, k = s % 6, t = this.next, roots = [0, 0, -4, -2, 0, -4, 3, -5, 0, 0, 5, 3, -4, -2, 0, 0], r = roots[bar], hz = n => 146.83 * Math.pow(2, n / 12);
      const mel = [[0, null, 3, 7, null, 5], [3, null, 2, 0, null, null], [8, null, 7, 5, null, 3], [5, null, 3, 2, null, null], [0, null, 3, 7, null, 10], [12, null, 10, 8, null, 7], [7, 8, 7, 3, null, 5], [2, null, null, -1, null, null]][bar % 8];
      if (k === 0) { this.note(t, hz(r - 24), S * 6, battle ? .13 : .075, battle ? 520 : 300); if (bar % 2 === 0) this.note(t, hz(r - 12 + 7), S * 12, .035, 700); }
      if (battle) { if (k === 0 || k === 3) this.drum(t, .8); else if (Math.random() < .5) this.drum(t, .28); if (k % 1 === 0) this.note(t, hz(r - 12), S * .7, .05, 900); } else if (k === 0) this.drum(t, .22);
      const m = mel[k]; if (m !== null && (bar < 8 || k % 2 === 0) && (battle || (s / 96 | 0) % 2 === 0)) this.pluck(t, hz(m + (battle ? 0 : 12)), battle ? .11 : .085);
      this.next += S;
    }
  }
  update(dt, st) {
    if (!this.ok) return; const t = this.ctx.currentTime, w = Math.sin(t * .23) * .5 + .5;
    this.sea.g.gain.setTargetAtTime(.13 + st.sea * .16 + w * .04, t, .4); this.sea.f.frequency.setTargetAtTime(300 + st.sea * 260 + w * 120, t, .5); this.wash.g.gain.setTargetAtTime(.012 + st.speed * .0065, t, .3); this.wind.g.gain.setTargetAtTime(.012 + st.rain * .10 + st.speed * .0015, t, .5); this.wind.f.frequency.setTargetAtTime(420 + w * 340 + st.rain * 220, t, .7); this.rain.g.gain.setTargetAtTime(st.rain * .055, t, .5);
    if (Math.random() < dt * .22) this.creak(); if (Math.random() < dt * .05 * (1 - st.rain)) this.gull(); this.music(st.battle);
  }
}
