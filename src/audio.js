// audio.js — the audio manager. Everything is synthesised with Web Audio (no samples) until the real tracks arrive.
// The context is made / resumed on the first tap (main.js: begin()), as phones demand.
//
//   const audio = createAudio();
//   audio.unlock()                      call from a tap / key press: builds the graph (master -> compressor -> out)
//   audio.set({ sound, music })         sound on / off (mute everything), music volume 0..1          (settings panel)
//   audio.frame(dt, s)                  once per frame: s = { speed (m/s), gas 0..1, drift 0..1, boost 0..1, run: bool }
//                                       engine putter, tyre squeal, boost rush, and the music scheduler
//   audio.horn(kind, dist, pan, long)   STAGE 3: kind: car | taxi | bus | bike | tuk | song ; dist in metres ; pan -1..1
//   audio.thud(strength) .whoosh() .heartbeat(k) .click() .pickup() .blip(f) .countBeep(go) .fanfare()      one-shots
//   audio.playTrack(name)               THE HOOK FOR THE REAL MUSIC: plays assets/music/<name>.mp3 on a loop through the music
//                                       volume and switches the placeholder beat off. Resolves false (and the beat carries on)
//                                       if the file is not there. main.js asks for the tracks listed in assets/music/tracks.json.
//   audio.stopTrack()                   back to the placeholder beat
//   audio.count                         horns asked for so far (the test rig reads this: headless has no sound)
//   audio.calls                         { thud, whoosh, heartbeat, click, ... } how often each one-shot was asked for (test rig)

const VOICE = {
  car: { f: [415, 520], type: 'square', len: 0.22, gain: 0.5 },
  taxi: { f: [440, 554], type: 'square', len: 0.16, gain: 0.5 },
  song: { f: [370, 466], type: 'square', len: 0.24, gain: 0.5 },
  bus: { f: [233, 277], type: 'sawtooth', len: 0.5, gain: 0.7 },
  bike: { f: [830], type: 'square', len: 0.1, gain: 0.34 },
  tuk: { f: [620, 655], type: 'sawtooth', len: 0.13, gain: 0.45 },
};

// ---- the placeholder race music: a light "3cha" (สามช่า) loop. 16 steps to the bar, 4 bars. ----
const BPM = 126, STEP_S = 60 / BPM / 4;
const KICK = [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0.6, 0, 0, 0, 0, 0];
const CHING = [2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0];   // 1 = open "ching", 2 = damped "chap"
const CHA = [1, 0, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 1, 0, 1, 0];   // cha-cha-CHA across the bar line
const ROOTS = [110, 110, 146.83, 164.81];                          // A  A  D  E
const BASS = [[0, 1], [3, 1], [6, 1.5], [8, 1], [11, 1.25], [14, 1.5]]; // [step, x root]
const LEAD = [[0, 4, 440], [0, 7, 523.25], [0, 10, 587.33], [1, 2, 659.25], [1, 6, 587.33], [1, 12, 523.25],
  [2, 4, 587.33], [2, 7, 698.46], [2, 10, 880], [3, 2, 783.99], [3, 6, 659.25], [3, 12, 587.33]]; // [bar, step, Hz]: a phin-ish pluck

export function createAudio() {
  let ctx = null, master = null, sfx = null, musicBus = null, noiseBuf = null, lastAt = -1, live = 0;
  let eng = null, sq = null, rush = null, rail = null;
  let sound = true, musicVol = 0.6, away = false;
  // music scheduler
  let mNext = 0, mStep = 0, mOn = false;
  // mp3 track (when one exists)
  let trackEl = null, trackNode = null, trackName = null;
  const calls = { thud: 0, whoosh: 0, heartbeat: 0, click: 0, pickup: 0, blip: 0, count: 0, fanfare: 0, notes: 0 };
  const ok = () => ctx && sound && ctx.state === 'running';
  const applyVol = () => {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(sound ? 0.42 : 0, t, 0.03);
    musicBus.gain.setTargetAtTime(musicVol * 0.5, t, 0.05);
  };
  /** One enveloped oscillator: f0 -> f1 over len, peak gain g. */
  const tone = (type, f0, f1, len, g, at = 0, dest = sfx, attack = 0.004) => {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), v = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + len);
    v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + attack); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(v); v.connect(dest); o.start(t); o.stop(t + len + 0.03);
    o.onended = () => { try { v.disconnect(); } catch (e) { /* gone */ } };
  };
  /** A burst of filtered noise. */
  const hiss = (type, f0, f1, q, len, g, at = 0, dest = sfx, attack = 0.004) => {
    const t = ctx.currentTime + at, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain();
    n.buffer = noiseBuf; n.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + len);
    v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(g, t + attack); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
    n.connect(f); f.connect(v); v.connect(dest); n.start(t, Math.random() * 1.5); n.stop(t + len + 0.03);
    n.onended = () => { try { v.disconnect(); } catch (e) { /* gone */ } };
  };
  const build = () => {
    master = ctx.createGain(); master.gain.value = sound ? 0.42 : 0;
    const comp = ctx.createDynamicsCompressor(); // a street full of horns must not clip
    master.connect(comp); comp.connect(ctx.destination);
    sfx = ctx.createGain(); sfx.gain.value = 1; sfx.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = musicVol * 0.5; musicBus.connect(master);
    // two seconds of white noise, shared by the squeal, the rush, the cymbals and the thuds
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loopNoise = () => { const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true; n.start(); return n; };
    // engine: a two-stroke putter. A saw and a square an octave down through a low-pass, chopped by an LFO at the firing
    // rate (slow and lumpy at idle: ring-ding-ding; a buzz at speed).
    {
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain(), am = ctx.createGain(), lp = ctx.createBiquadFilter(), g = ctx.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; lfo.type = 'sine';
      o1.frequency.value = 44; o2.frequency.value = 22; lfo.frequency.value = 11;
      lp.type = 'lowpass'; lp.frequency.value = 500; lp.Q.value = 2.5;
      am.gain.value = 0.6; depth.gain.value = 0.4; g.gain.value = 0;
      const m2 = ctx.createGain(); m2.gain.value = 0.55;
      o1.connect(am); o2.connect(m2); m2.connect(am); lfo.connect(depth); depth.connect(am.gain); am.connect(lp); lp.connect(g); g.connect(sfx);
      o1.start(); o2.start(); lfo.start();
      eng = { o1, o2, lfo, lp, g };
    }
    // tyre squeal: a narrow band of noise that wavers
    {
      const n = loopNoise(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = 2100; bp.Q.value = 9; g.gain.value = 0;
      n.connect(bp); bp.connect(g); g.connect(sfx);
      sq = { bp, g };
    }
    // the boost: rushing air for as long as it lasts
    {
      const n = loopNoise(), bp = ctx.createBiquadFilter(), g = ctx.createGain();
      bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.7; g.gain.value = 0;
      n.connect(bp); bp.connect(g); g.connect(sfx);
      rush = { bp, g };
    }
    // stage 6: a Skytrain overhead: a low rumble of noise with the clatter of the rail joints in it
    {
      const n = loopNoise(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), am = ctx.createGain(), lfo = ctx.createOscillator(), depth = ctx.createGain();
      const hum = ctx.createOscillator(), hg = ctx.createGain();
      lp.type = 'lowpass'; lp.frequency.value = 220; lp.Q.value = 0.8; g.gain.value = 0; am.gain.value = 0.7;
      lfo.type = 'square'; lfo.frequency.value = 5.5; depth.gain.value = 0.3;
      hum.type = 'sawtooth'; hum.frequency.value = 58; hg.gain.value = 0.16;
      n.connect(lp); hum.connect(hg); hg.connect(lp); lp.connect(am); lfo.connect(depth); depth.connect(am.gain); am.connect(g); g.connect(sfx);
      lfo.start(); hum.start();
      rail = { lp, g, hum };
    }
  };
  // ---- music ----
  const note = (at, k, bar, step) => {
    calls.notes++;
    if (KICK[step]) tone('sine', 120, 42, 0.2, 0.9 * KICK[step], at, musicBus);
    if (CHING[step] === 1) { tone('sine', 2650, 2650, 0.5, 0.16, at, musicBus); tone('sine', 3975, 3975, 0.3, 0.07, at, musicBus); hiss('highpass', 7000, 7000, 0.7, 0.12, 0.05, at, musicBus); }
    else if (CHING[step] === 2) { tone('sine', 2500, 2500, 0.05, 0.13, at, musicBus); hiss('highpass', 6000, 6000, 0.7, 0.04, 0.05, at, musicBus); }
    if (CHA[step]) tone('triangle', 330, 210, 0.11, 0.42 * CHA[step], at, musicBus);
    const root = ROOTS[bar];
    for (const [st, m] of BASS) if (st === step) tone('triangle', root * m, root * m, 0.2, 0.55, at, musicBus, 0.008);
    for (const [b, st, f] of LEAD) if (b === bar && st === step && k % 2 === 1) tone('triangle', f, f, 0.32, 0.12, at, musicBus, 0.003);
  };
  const schedule = () => { // called every frame while the game runs: queue the notes of the next 0.2 s
    const t = ctx.currentTime;
    if (mNext < t - 0.1) { mNext = t + 0.06; } // (first note, or back from a pause / a hidden tab)
    while (mNext < t + 0.2) {
      const bar = Math.floor(mStep / 16) % 4;
      note(mNext - t, Math.floor(mStep / 64), bar, mStep % 16);
      mStep++; mNext += STEP_S;
    }
  };

  const api = {
    count: 0, last: null, muted: false, calls, BPM,
    get ctx() { return ctx; },
    get graph() { return { master: !!master, engine: !!eng, squeal: !!sq, rush: !!rush, music: !!musicBus, track: trackName }; },
    get musicOn() { return mOn; },
    unlock() {
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          ctx = new AC();
          build();
        }
        if (ctx.state === 'suspended' && !away) ctx.resume();
      } catch (e) { ctx = null; api.error = String(e && e.message || e); }
    },
    set(o) {
      if (o.sound !== undefined) { sound = !!o.sound; api.muted = !sound; }
      if (o.music !== undefined) musicVol = Math.max(0, Math.min(1, +o.music || 0));
      applyVol();
      if (trackEl) { try { if (!sound || musicVol <= 0) trackEl.pause(); else if (mOn) trackEl.play().catch(() => {}); } catch (e) { /* ignore */ } }
    },
    /** Race music on / off (the placeholder beat, or the mp3 if one is playing). */
    music(on) {
      if (on === mOn) return;
      mOn = on; if (on) { mStep = 0; mNext = 0; }
      if (trackEl) { try { if (on && sound) { trackEl.currentTime = 0; trackEl.play().catch(() => {}); } else trackEl.pause(); } catch (e) { /* ignore */ } }
    },
    frame(dt, s) {
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime, run = s.run && sound;
      const sp = Math.abs(s.speed), f = 40 + sp * 5.2 + s.gas * 10 + s.boost * 30;
      eng.o1.frequency.setTargetAtTime(f, t, 0.05); eng.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
      eng.lfo.frequency.setTargetAtTime(Math.min(48, 9 + sp * 1.5), t, 0.05);
      eng.lp.frequency.setTargetAtTime(420 + sp * 55 + s.gas * 260 + s.boost * 900, t, 0.06);
      eng.g.gain.setTargetAtTime(run ? 0.085 + Math.min(1, sp / 20) * 0.075 + s.gas * 0.03 : 0, t, 0.08);
      sq.g.gain.setTargetAtTime(run ? s.drift * 0.16 : 0, t, 0.05);
      sq.bp.frequency.setTargetAtTime(1900 + sp * 28 + Math.sin(t * 13) * 120, t, 0.04);
      rush.g.gain.setTargetAtTime(run ? s.boost * 0.34 : 0, t, 0.1);
      rush.bp.frequency.setTargetAtTime(700 + sp * 30, t, 0.1);
      const rb = s.rumble || 0; // (0..1: how close the train is)
      rail.g.gain.setTargetAtTime(run ? rb * rb * 0.5 : 0, t, 0.15); rail.lp.frequency.setTargetAtTime(160 + rb * 420, t, 0.2); rail.hum.frequency.setTargetAtTime(52 + rb * 22, t, 0.3);
      if (mOn && run && !trackEl && musicVol > 0) schedule();
      if (trackEl && mOn) { try { if (!s.run && !trackEl.paused) trackEl.pause(); else if (run && trackEl.paused && musicVol > 0) trackEl.play().catch(() => {}); } catch (e) { /* ignore */ } }
    },
    /** A hit: strength = the tuk-tuk's change of velocity in m/s. */
    thud(strength = 3) {
      calls.thud++; if (!ok()) return;
      const k = Math.max(0.25, Math.min(1, strength / 8));
      tone('sine', 110, 38, 0.22, 0.9 * k); hiss('lowpass', 900, 200, 0.7, 0.18, 0.7 * k);
      if (k > 0.6) hiss('bandpass', 3200, 1800, 2, 0.25, 0.16 * k, 0.02); // glass / tin rattle on the big ones
    },
    /** A rival's tuk-tuk into the side of ours: tin on tin, then the thud. */
    clank() {
      calls.clank = (calls.clank || 0) + 1; if (!ok()) return;
      tone('square', 1250, 420, 0.12, 0.22); tone('triangle', 2100, 900, 0.09, 0.16, 0.015);
      hiss('bandpass', 2600, 1200, 3, 0.2, 0.5); tone('sine', 140, 48, 0.24, 0.8, 0.02);
    },
    /** The app went away (another app, a call, the screen off): everything stops. resume() from a tap brings it back. */
    suspend() { away = true; try { if (ctx && ctx.state === 'running') ctx.suspend(); if (trackEl) trackEl.pause(); } catch (e) { /* ignore */ } },
    resume() {
      if (!away) return; away = false;
      try { if (ctx && ctx.state === 'suspended') ctx.resume(); if (trackEl && mOn && sound && musicVol > 0) trackEl.play().catch(() => {}); } catch (e) { /* ignore */ }
    },
    get away() { return away; },
    whoosh() { calls.whoosh++; if (!ok()) return; hiss('bandpass', 260, 4200, 1.2, 0.9, 0.85, 0, sfx, 0.25); tone('sawtooth', 90, 520, 0.7, 0.16, 0, sfx, 0.2); },
    /** lub-dub. k = 1 pounding (boost) ... 0.5 slow and heavy (comedown). */
    heartbeat(k = 1) {
      calls.heartbeat++; if (!ok()) return;
      tone('sine', 66, 36, 0.16, 0.95 * (0.6 + 0.4 * k)); tone('sine', 58, 34, 0.14, 0.7 * (0.6 + 0.4 * k), 0.13 + (1 - k) * 0.09);
    },
    click() { calls.click++; if (!ok()) return; tone('square', 1300, 900, 0.045, 0.16); },
    pickup() { calls.pickup++; if (!ok()) return; tone('triangle', 880, 880, 0.09, 0.4); tone('triangle', 1318.5, 1318.5, 0.16, 0.4, 0.07); tone('sine', 1760, 1760, 0.3, 0.2, 0.14); },
    /** score pop: higher with the combo */
    blip(mult = 1) { calls.blip++; if (!ok()) return; { const f = 620 * Math.pow(1.122, Math.min(10, mult - 1)); tone('triangle', f, f * 1.5, 0.09, 0.28); }; },
    countBeep(go) { calls.count++; if (!ok()) return; tone('square', go ? 880 : 440, go ? 880 : 440, go ? 0.5 : 0.16, 0.3); },
    fanfare() { calls.fanfare++; if (!ok()) return; [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone('triangle', f, f, i === 3 ? 0.6 : 0.16, 0.42, i * 0.13)); },
    /**
     * The hook for the real tracks: assets/music/<name>.mp3, looped, through the music volume. Resolves true once it plays
     * (the placeholder beat stops), false if the file is missing or cannot play (the beat carries on).
     */
    playTrack(name) {
      return new Promise((resolve) => {
        try {
          api.stopTrack();
          const el = new Audio();
          el.loop = true; el.preload = 'auto'; el.crossOrigin = 'anonymous';
          let done = false;
          const fail = () => { if (done) return; done = true; resolve(false); };
          el.addEventListener('error', fail);
          el.addEventListener('canplaythrough', () => {
            if (done) return; done = true;
            trackEl = el; trackName = name;
            try { if (ctx) { trackNode = ctx.createMediaElementSource(el); trackNode.connect(musicBus); } else el.volume = musicVol; } catch (e) { el.volume = musicVol; }
            if (mOn && sound && musicVol > 0) el.play().catch(() => {});
            resolve(true);
          }, { once: true });
          el.src = 'assets/music/' + encodeURIComponent(name) + '.mp3';
          el.load();
          setTimeout(fail, 15000);
        } catch (e) { resolve(false); }
      });
    },
    stopTrack() {
      if (!trackEl) return;
      try { trackEl.pause(); if (trackNode) trackNode.disconnect(); } catch (e) { /* ignore */ }
      trackEl = null; trackNode = null; trackName = null;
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
      out.connect(sfx); g.connect(lp);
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
