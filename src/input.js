// input.js — touch + keyboard + gamepad -> { steer, gas, brake, drift, auto }. No game logic here.
// (Stage 1 controls are temporary: stage 4 builds the real HUD on top of the same state object.)
//   Touch:    hold the left / right half of the screen to steer; on-screen GAS, BRAKE and DRIFT buttons
//             (multi-touch: every finger is tracked on its own, so steering and buttons work together).
//   Keys:     arrows or A/D steer, W/up = gas, S/down = brake then reverse, Space = drift.
//   Gamepad:  left stick steers, RT gas, LT brake / reverse, A drift.
//   AUTO:     auto-accelerate (on by default, like stage 0): the tuk-tuk cruises by itself, GAS is extra speed.
export function createInput(target = window, o = {}) {
  const keys = new Set();
  const touches = new Map(); // pointerId -> -1 | +1
  const held = { gas: 0, brake: 0, drift: 0 }; // fingers on each button
  const state = { steer: 0, gas: 0, brake: 0, drift: false, auto: true, throttle: 0, pad: false };
  try { const a = localStorage.getItem('ut-auto'); if (a !== null) state.auto = a === '1'; } catch (e) { /* private mode */ }
  const isUI = (e) => e.target && e.target.closest && e.target.closest('button, a, .ui');

  const sideOf = (e) => (e.clientX < window.innerWidth / 2 ? -1 : 1);
  target.addEventListener('pointerdown', (e) => { if (!isUI(e)) touches.set(e.pointerId, sideOf(e)); });
  target.addEventListener('pointermove', (e) => { if (touches.has(e.pointerId)) touches.set(e.pointerId, sideOf(e)); });
  const end = (e) => touches.delete(e.pointerId);
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);
  window.addEventListener('blur', () => { touches.clear(); keys.clear(); held.gas = held.brake = held.drift = 0; for (const b of Object.values(buttons)) if (b) b.classList.remove('on'); });

  // on-screen buttons: each keeps its own pointer (capture), so a thumb can rest on GAS while another steers
  const buttons = o.buttons || {};
  for (const name of ['gas', 'brake', 'drift']) {
    const el = buttons[name];
    if (!el) continue;
    const mine = new Set();
    const down = (e) => { e.preventDefault(); mine.add(e.pointerId); try { el.setPointerCapture(e.pointerId); } catch (err) { /* old browser */ } held[name] = mine.size; el.classList.add('on'); };
    const up = (e) => { if (!mine.delete(e.pointerId)) return; held[name] = mine.size; if (!mine.size) el.classList.remove('on'); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  const showAuto = () => { if (buttons.auto) { buttons.auto.textContent = 'AUTO GAS: ' + (state.auto ? 'ON' : 'OFF'); buttons.auto.classList.toggle('on', state.auto); } };
  if (buttons.auto) buttons.auto.addEventListener('click', () => { state.auto = !state.auto; showAuto(); try { localStorage.setItem('ut-auto', state.auto ? '1' : '0'); } catch (e) { /* ignore */ } });
  showAuto();

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  const dead = (v, d = 0.14) => (Math.abs(v) < d ? 0 : (v - Math.sign(v) * d) / (1 - d));
  state.poll = () => {
    let s = 0;
    for (const v of touches.values()) s += v;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) s -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) s += 1;
    let gas = keys.has('ArrowUp') || keys.has('KeyW') || held.gas ? 1 : 0;
    let brake = keys.has('ArrowDown') || keys.has('KeyS') || held.brake ? 1 : 0;
    let drift = keys.has('Space') || held.drift > 0;
    // first connected standard gamepad
    state.pad = false;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp || !gp.connected) continue;
      state.pad = true;
      const b = (i) => (gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0);
      s += dead(gp.axes[0] || 0) + (b(15) - b(14)); // stick or d-pad
      gas = Math.max(gas, b(7)); brake = Math.max(brake, b(6));
      drift = drift || b(0) > 0.5;
      break;
    }
    state.steer = Math.max(-1, Math.min(1, s));
    state.gas = gas; state.brake = brake; state.drift = drift;
    state.throttle = gas - brake; // (stage 0 name, kept for anything still reading it)
    return state;
  };
  return state;
}
