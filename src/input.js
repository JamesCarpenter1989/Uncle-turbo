// input.js — touch + keyboard -> { steer, throttle }. No game logic here.
// Touch: hold the left / right half of the screen to steer.
// Keys:  arrows or A/D steer, W/up = a bit faster, S/down = slower.
export function createInput(target = window) {
  const keys = new Set();
  const touches = new Map(); // pointerId -> -1 | +1
  const state = { steer: 0, throttle: 0 };
  const isUI = (e) => e.target && e.target.closest && e.target.closest('button, a, .ui');

  const sideOf = (e) => (e.clientX < window.innerWidth / 2 ? -1 : 1);
  target.addEventListener('pointerdown', (e) => { if (!isUI(e)) touches.set(e.pointerId, sideOf(e)); });
  target.addEventListener('pointermove', (e) => { if (touches.has(e.pointerId)) touches.set(e.pointerId, sideOf(e)); });
  const end = (e) => touches.delete(e.pointerId);
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);
  window.addEventListener('blur', () => { touches.clear(); keys.clear(); });

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  state.poll = () => {
    let s = 0;
    for (const v of touches.values()) s += v;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) s -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) s += 1;
    state.steer = Math.max(-1, Math.min(1, s));
    state.throttle = (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0) - (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0);
    return state;
  };
  return state;
}
