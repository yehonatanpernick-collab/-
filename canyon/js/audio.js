// All sound is synthesised with WebAudio - no audio files.
export class Sound {
  constructor() { this.ctx = null; this.muted = false; }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp); comp.connect(ctx.destination);
    const len = ctx.sampleRate * 3;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let brown = 0;
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const b = this.brown.getChannelData(0);
    for (let i = 0; i < len; i++) { d[i] = Math.random() * 2 - 1; brown = (brown + 0.02 * d[i]) / 1.02; b[i] = brown * 3.5; }

    const loop = (buffer, type, freq, q = 0.7) => {
      const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
      return { g, f };
    };
    this.rumble = loop(this.brown, 'lowpass', 220);
    this.roar = loop(this.noise, 'bandpass', 700, 0.5);
    this.wind = loop(this.noise, 'highpass', 2600);
    const whine = ctx.createOscillator(); whine.type = 'sawtooth'; whine.frequency.value = 900;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 1800; wf.Q.value = 6;
    const wg = ctx.createGain(); wg.gain.value = 0;
    whine.connect(wf); wf.connect(wg); wg.connect(this.master); whine.start();
    this.whine = { o: whine, g: wg };

    // slow orchestral drone for the cinematic mood
    this.music = ctx.createGain(); this.music.gain.value = 0;
    const mf = ctx.createBiquadFilter(); mf.type = 'lowpass'; mf.frequency.value = 900;
    this.music.connect(mf); mf.connect(this.master);
    this.voices = [0, 1, 2, 3].map(i => [-6, 6].map(det => {
      const o = ctx.createOscillator(); o.type = i ? 'sawtooth' : 'triangle'; o.detune.value = det;
      const g = ctx.createGain(); g.gain.value = i ? 0.035 : 0.14;
      o.connect(g); g.connect(this.music); o.start();
      return o;
    })).flat();
    this.chords = [[73.42, 146.83, 220, 293.66], [58.27, 116.54, 233.08, 349.23], [65.41, 130.81, 196, 329.63], [55, 110, 220, 277.18]];
    this.bar = -1; this.beat = 0; this.nextBeat = 0;
  }

  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.8; }
  suspend() { this.ctx?.suspend(); }
  resume() { this.ctx?.resume(); }

  update({ speed, burner, inCockpit, combat, alive }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.12);
    const a = alive ? 1 : 0.15;
    set(this.rumble.g.gain, (0.28 + burner * 0.55) * a);
    set(this.rumble.f.frequency, 160 + burner * 380);
    set(this.roar.g.gain, (0.025 + burner * 0.16) * a * (inCockpit ? 0.5 : 1));
    set(this.roar.f.frequency, 420 + speed * 1.6);
    set(this.wind.g.gain, Math.max(0, (speed - 140) / 300) * 0.07 * a);
    set(this.whine.g.gain, 0.012 * a);
    set(this.whine.o.frequency, 620 + speed * 2.2 + burner * 500);
    set(this.music.gain, combat ? 0.34 : 0.5);
    if (t >= this.nextBeat) {
      this.nextBeat = Math.max(this.nextBeat + (combat ? 0.42 : 0.9), t + 0.05);
      if (this.beat % (combat ? 16 : 8) === 0) {
        this.bar = (this.bar + 1) % this.chords.length;
        this.voices.forEach((o, i) => o.frequency.setTargetAtTime(this.chords[this.bar][i >> 1], t, 0.8));
      }
      if (combat) this.drum(this.beat % 4 === 0 ? 0.5 : 0.18, this.beat % 4 === 0 ? 90 : 130);
      else if (this.beat % 8 === 0) this.drum(0.35, 70);
      this.beat++;
    }
  }

  drum(vol, freq) {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(35, t + 0.3);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.5);
  }

  burst(dur, vol, type, f0, f1, buffer) {
    if (!this.ctx || vol < 0.005) return;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buffer || this.noise;
    f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  gun() { this.burst(0.09, 0.32, 'lowpass', 2400, 300); }
  missile() { this.burst(1.6, 0.55, 'bandpass', 2400, 300); }
  flare() { this.burst(0.5, 0.3, 'highpass', 3000, 900); }
  hit() { this.burst(0.25, 0.6, 'bandpass', 1800, 200); }
  explosion(dist) {
    const v = Math.min(1, 260 / Math.max(dist, 60));
    this.burst(2.6, v * 1.4, 'lowpass', 1400, 45, this.brown);
    this.burst(0.5, v * 0.7, 'lowpass', 5000, 200);
  }
  tone(freq, dur, vol = 0.08, type = 'square') {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur);
  }
}
