// sound.js — a small two-stroke putter and the murmur of the street, made from oscillators and noise. Starts with the first touch.
export class Sound {
  constructor() { this.on = true; this.c = null; }
  start() {
    if (this.c) return; const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = (this.c = new A()), g = (this.g = c.createGain()); g.gain.value = this.on ? .5 : 0; g.connect(c.destination); const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = (b + .03 * w) / 1.03; d[i] = b * 3.2; }
    const nz = (f, q, v, t = 'bandpass') => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const fl = c.createBiquadFilter(); fl.type = t; fl.frequency.value = f; fl.Q.value = q; const a = c.createGain(); a.gain.value = v; s.connect(fl).connect(a).connect(g); s.start(); return a; }; nz(420, .5, .16); nz(1300, .8, .05); this.wind = nz(900, .4, 0);
    // the engine: a pulse train through a pipe
    const o = (this.o = c.createOscillator()), o2 = (this.o2 = c.createOscillator()); o.type = 'sawtooth'; o2.type = 'square'; const sh = c.createWaveShaper(), cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; cv[i] = Math.tanh(x * 3) * .6 + (x > .55 ? .5 : 0); } sh.curve = cv; const f = (this.f = c.createBiquadFilter()); f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 3; const e = (this.e = c.createGain()); e.gain.value = .05; const m = c.createGain(); m.gain.value = .35; o.connect(sh); o2.connect(m).connect(sh); sh.connect(f).connect(e).connect(g); o.start(); o2.start();
  }
  toggle() { this.on = !this.on; this.start(); if (this.c) { this.c.resume(); this.g.gain.setTargetAtTime(this.on ? .5 : 0, this.c.currentTime, .08); } return this.on; }
  update(D, I) { if (!this.c) return; const t = this.c.currentTime, r = Math.abs(D.v) / 13.5, rev = 26 + r * 62 + (I.gas ? 9 : 0); this.o.frequency.setTargetAtTime(rev, t, .06); this.o2.frequency.setTargetAtTime(rev * .5, t, .06); this.f.frequency.setTargetAtTime(320 + r * 700 + (I.gas ? 260 : 0), t, .08); this.e.gain.setTargetAtTime(.045 + r * .05 + (I.gas ? .03 : 0), t, .08); this.wind.gain.setTargetAtTime(r * .10, t, .2); }
}
