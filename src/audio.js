// audio.js — STAGE 3: placeholder horns, synthesised with Web Audio (no samples). The context is made / resumed on the
// first tap (main.js: begin()), as phones demand. Stage 4+ can hang the engine, tyres and music on the same context.
//
//   const audio = createAudio();
//   audio.unlock()                      call from a tap / key press
//   audio.horn(kind, dist, pan, long)   kind: car | taxi | bus | bike | tuk | song ; dist in metres ; pan -1..1
//   audio.count                         horns asked for so far (the test rig reads this: headless has no sound)

const VOICE = {
  car: { f: [415, 520], type: 'square', len: 0.22, gain: 0.5 },
  taxi: { f: [440, 554], type: 'square', len: 0.16, gain: 0.5 },
  song: { f: [370, 466], type: 'square', len: 0.24, gain: 0.5 },
  bus: { f: [233, 277], type: 'sawtooth', len: 0.5, gain: 0.7 },
  bike: { f: [830], type: 'square', len: 0.1, gain: 0.34 },
  tuk: { f: [620, 655], type: 'sawtooth', len: 0.13, gain: 0.45 },
};

export function createAudio() {
  let ctx = null, master = null, lastAt = -1, live = 0;
  const api = {
    count: 0, last: null, muted: false,
    get ctx() { return ctx; },
    unlock() {
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          master = ctx.createGain(); master.gain.value = 0.42;
          const comp = ctx.createDynamicsCompressor(); // a street full of horns must not clip
          master.connect(comp); comp.connect(ctx.destination);
        }
        if (ctx.state === 'suspended') ctx.resume();
      } catch (e) { ctx = null; }
    },
    horn(kind = 'car', dist = 0, pan = 0, long = false) {
      api.count++; api.last = kind;
      if (!ctx || api.muted || ctx.state !== 'running' || dist > 110 || live >= 5) return;
      const t = ctx.currentTime;
      if (t - lastAt < 0.07) return;
      lastAt = t;
      const v = VOICE[kind] || VOICE.car, vol = v.gain / (1 + (dist / 14) ** 2 * 0.9 + dist / 30);
      if (vol < 0.012) return;
      const g = ctx.createGain(), lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = Math.max(700, 3400 - dist * 26); // far horns are duller
      let out = lp;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); lp.connect(p); out = p; }
      out.connect(master); g.connect(lp);
      // one beep, or beep-beeeep when really cross
      const beeps = long ? [[0, v.len * 0.8], [v.len * 0.8 + 0.07, v.len * 2.4]] : [[0, v.len]];
      let end = t;
      for (const [at, len] of beeps) {
        const a = t + at, b = a + len;
        g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(vol, a + 0.012);
        g.gain.setValueAtTime(vol, b - 0.03); g.gain.linearRampToValueAtTime(0, b);
        end = b;
      }
      const det = 1 + (Math.random() - 0.5) * 0.05; // no two horns quite alike
      for (const f of v.f) {
        const o = ctx.createOscillator(); o.type = v.type; o.frequency.value = f * det;
        o.connect(g); o.start(t); o.stop(end + 0.02);
      }
      live++;
      setTimeout(() => { live--; try { g.disconnect(); out.disconnect(); } catch (e) { /* gone */ } }, (end - t) * 1000 + 120);
    },
  };
  return api;
}
