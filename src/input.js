// input.js — touch + keyboard + gamepad -> { steer, gas, brake, drift, auto } plus two one-shot presses (yaba, pause).
// No game logic here.
//   Touch (two thumbs, phone in landscape; every finger is tracked on its own):
//     left thumb:   the ◀ ▶ steering pad (slide across it without lifting); its top strip is DRIFT (slide up = steer + drift)
//                   — or, as a setting, hold the left / right half of the screen (the stage 0 way)
//     right thumb:  GAS (big), BRAKE / REVERSE beside it, the YABA pill above
//   Keys:     arrows or A/D steer, W/up = gas, S/down = brake then reverse, Space = drift, Shift or E = Yaba, P / Esc = pause.
//   Gamepad:  left stick (or d-pad) steers, RT gas, LT brake / reverse, A drift, X or RB Yaba, Start pause.
//   AUTO GAS: the tuk-tuk cruises by itself, GAS is extra speed (settings.autoGas).
//
//   const input = createInput(window, { settings, pad, buttons: { gas, brake, drift, yaba } });
//   const s = input.poll();     s.steer -1..1, s.gas / s.brake 0..1, s.drift, s.auto
//   input.take('yaba') / input.take('pause')   true once per press (keyboard, pad or touch)
export function createInput(target = window, o = {}) {
  const settings = o.settings || { steer: 'halves', autoGas: true };
  const keys = new Set();
  const touches = new Map(); // pointerId -> -1 | +1   (screen halves)
  const padT = new Map();    // pointerId -> { side: -1 | +1, drift }   (the ◀ ▶ pad)
  const held = { gas: 0, brake: 0, drift: 0 }; // fingers on each button
  const hits = { yaba: false, pause: false };
  const state = { steer: 0, gas: 0, brake: 0, drift: false, auto: true, throttle: 0, pad: false, padId: '', touched: false };
  const isUI = (e) => e.target && e.target.closest && e.target.closest('button, a, input, .ui');
  const buttons = o.buttons || {}, pad = o.pad || null;
  const releaseAll = () => {
    touches.clear(); padT.clear(); keys.clear(); held.gas = held.brake = held.drift = 0;
    for (const b of Object.values(buttons)) if (b) b.classList.remove('on');
    if (pad) pad.classList.remove('l', 'r', 'd');
  };

  // ---- steering by screen halves (setting) ----
  const sideOf = (e) => (e.clientX < window.innerWidth / 2 ? -1 : 1);
  target.addEventListener('pointerdown', (e) => { if (settings.steer === 'halves' && !isUI(e)) { touches.set(e.pointerId, sideOf(e)); state.touched = true; } });
  target.addEventListener('pointermove', (e) => { if (touches.has(e.pointerId)) touches.set(e.pointerId, sideOf(e)); });
  const end = (e) => touches.delete(e.pointerId);
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);
  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });

  // ---- the ◀ ▶ pad: one element, the side under the thumb steers; sliding across changes side without lifting ----
  if (pad) {
    // the top strip of the pad is DRIFT: slide the thumb up while steering and the handbrake goes on too (one thumb does both)
    const at = (e) => { const r = pad.getBoundingClientRect(); return { side: e.clientX < r.left + r.width / 2 ? -1 : 1, drift: e.clientY < r.top + r.height * 0.36 }; };
    const show = () => { let l = false, r = false, d = false; for (const v of padT.values()) { if (v.side < 0) l = true; else r = true; if (v.drift) d = true; } pad.classList.toggle('l', l); pad.classList.toggle('r', r); pad.classList.toggle('d', d); };
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); padT.set(e.pointerId, at(e)); state.touched = true; try { pad.setPointerCapture(e.pointerId); } catch (err) { /* synthetic / old browser */ } show(); });
    pad.addEventListener('pointermove', (e) => { if (padT.has(e.pointerId)) { padT.set(e.pointerId, at(e)); show(); } });
    const up = (e) => { if (padT.delete(e.pointerId)) show(); };
    pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up); pad.addEventListener('lostpointercapture', up);
    pad.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  // ---- on-screen buttons: each keeps its own pointers (capture), so a thumb can rest on GAS while another steers ----
  for (const name of ['gas', 'brake', 'drift']) {
    const el = buttons[name];
    if (!el) continue;
    const mine = new Set();
    const down = (e) => { e.preventDefault(); mine.add(e.pointerId); try { el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic / old browser */ } held[name] = mine.size; el.classList.add('on'); };
    const up = (e) => { if (!mine.delete(e.pointerId)) return; held[name] = mine.size; if (!mine.size) el.classList.remove('on'); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  if (buttons.yaba) { // a press, not a hold: fires on the way down so it is instant
    buttons.yaba.addEventListener('pointerdown', (e) => { e.preventDefault(); hits.yaba = true; });
    buttons.yaba.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  window.addEventListener('keydown', (e) => {
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (!e.repeat) {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyE') hits.yaba = true;
      if (e.code === 'KeyP' || e.code === 'Escape') hits.pause = true;
    }
    keys.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  const dead = (v, d = 0.14) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
  let padWas = 0; // bit mask of the gamepad buttons that were down last poll (for the one-shot presses)
  state.poll = () => {
    let s = 0;
    for (const v of touches.values()) s += v;
    let padDrift = false;
    for (const v of padT.values()) { s += v.side; if (v.drift) padDrift = true; }
    if (keys.has('ArrowLeft') || keys.has('KeyA')) s -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) s += 1;
    let gas = keys.has('ArrowUp') || keys.has('KeyW') || held.gas ? 1 : 0;
    let brake = keys.has('ArrowDown') || keys.has('KeyS') || held.brake ? 1 : 0;
    let drift = keys.has('Space') || held.drift > 0 || padDrift;
    // first connected standard gamepad
    state.pad = false;
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { pads = []; }
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      state.pad = true; state.padId = gp.id || 'gamepad';
      const b = (i) => (gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0);
      s += dead(gp.axes[0] || 0) + (b(15) - b(14)); // stick or d-pad
      gas = Math.max(gas, b(7)); brake = Math.max(brake, b(6));
      drift = drift || b(0) > 0.5;
      const now = (b(2) > 0.5 || b(5) > 0.5 ? 1 : 0) | (b(9) > 0.5 ? 2 : 0);
      if (now & 1 & ~padWas) hits.yaba = true;
      if (now & 2 & ~padWas) hits.pause = true;
      padWas = now;
      break;
    }
    if (!state.pad) padWas = 0;
    state.steer = Math.max(-1, Math.min(1, s));
    state.gas = gas; state.brake = brake; state.drift = drift;
    state.auto = !!settings.autoGas;
    state.throttle = gas - brake; // (stage 0 name, kept for anything still reading it)
    return state;
  };
  /** true once for each press of 'yaba' / 'pause' */
  state.take = (name) => { const h = hits[name]; hits[name] = false; return h; };
  state.releaseAll = releaseAll;
  return state;
}
