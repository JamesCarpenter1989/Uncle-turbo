// input.js — two thumbs (a steering pad on the left; gas, drift and brake on the right), a drag anywhere else to look round, and the keyboard.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export class Controls {
  constructor(cv) {
    this.k = {}; this.pad = 0; this.gas = this.brake = this.driftBtn = false; this.orbit = 0; this.tilt = 0; this.zoom = 0; this.steer = 0; this.looking = null; this.idle = 9; const $ = (i) => document.getElementById(i);
    addEventListener('keydown', (e) => { this.k[e.code] = 1; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.code === 'KeyC') { this.orbit = this.tilt = this.zoom = 0; } }); addEventListener('keyup', (e) => { delete this.k[e.code]; });
    addEventListener('blur', () => { this.k = {}; this.lift(); this.pad = 0; this.knob(0); }); addEventListener('contextmenu', (e) => e.preventDefault());
    this.pedals({ gas: $('gas'), drift: $('drift'), brake: $('brake') }); this.thumb($('pad'));
    cv.addEventListener('pointerdown', (e) => { this.looking = { id: e.pointerId, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { const l = this.looking; if (!l || l.id !== e.pointerId) return; this.orbit -= (e.clientX - l.x) / innerWidth * 5.2; this.tilt = clamp(this.tilt + (e.clientY - l.y) / innerHeight * 1.5, -.47, .55); l.x = e.clientX; l.y = e.clientY; this.idle = 0; });
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => (this.looking = null)); cv.addEventListener('wheel', (e) => { this.zoom = clamp(this.zoom + e.deltaY * .004, -2.9, 3); e.preventDefault(); }, { passive: false });
  }
  /** the right thumb: one finger works all three, by where it is now, so it can slide from one to another. DRIFT keeps the gas on; in the gaps the last one holds */
  pedals(B) {
    const at = new Map(), show = () => { const on = new Set(at.values()); this.driftBtn = on.has('drift'); this.gas = on.has('gas') || this.driftBtn; this.brake = on.has('brake'); B.gas.classList.toggle('on', this.gas); B.drift.classList.toggle('on', this.driftBtn); B.brake.classList.toggle('on', this.brake); }; this.lift = () => { at.clear(); show(); };
    const find = (e, was) => { for (const k in B) { const r = B[k].getBoundingClientRect(), m = k === 'brake' && was !== 'brake' ? 10 : 0; /* sliding on to the brake has to be meant */ if (e.clientX >= r.left && e.clientX <= r.right - m && e.clientY >= r.top && e.clientY <= r.bottom) return k; } return was; };
    for (const k in B) { const b = B[k]; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); at.set(e.pointerId, k); show(); }); b.addEventListener('pointermove', (e) => { const was = at.get(e.pointerId); if (!was) return; const now = find(e, was); if (now !== was) { at.set(e.pointerId, now); show(); } }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, (e) => { if (at.delete(e.pointerId)) show(); }); }
  }
  /** the left thumb only steers */
  thumb(pad) {
    this.kn = document.getElementById('knob'); let id = null, x0 = 0; const mv = (e) => { if (e.pointerId !== id) return; const v = clamp((e.clientX - x0) / this.span, -1, 1); this.pad = Math.sign(v) * Math.pow(Math.abs(v), 1.25); this.knob(v); };
    pad.addEventListener('pointerdown', (e) => { e.preventDefault(); if (id !== null) return; id = e.pointerId; pad.setPointerCapture(id); const r = pad.getBoundingClientRect(); x0 = clamp(e.clientX, r.left + r.width * .3, r.right - r.width * .3); this.span = r.width * .36; pad.classList.add('on'); mv(e); }); pad.addEventListener('pointermove', mv);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(t, (e) => { if (e.pointerId !== id) return; id = null; this.pad = 0; this.knob(0); pad.classList.remove('on'); });
  }
  knob(v) { this.kn.style.transform = `translateX(${v * 100}%)`; }
  poll(dt) {
    const k = this.k, key = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0), want = key || this.pad; this.steer += clamp(want - this.steer, -7 * dt, 7 * dt); const gas = this.gas || !!(k.ArrowUp || k.KeyW), brake = this.brake || !!(k.ArrowDown || k.KeyS), drift = this.driftBtn || !!k.Space; if (k.KeyQ) this.orbit += 1.8 * dt; if (k.KeyE) this.orbit -= 1.8 * dt;
    this.idle += dt; if (gas && !this.looking && this.idle > .8) { this.orbit = Math.atan2(Math.sin(this.orbit), Math.cos(this.orbit)); const q = 1 - Math.exp(-dt * 2.2); this.orbit -= this.orbit * q; this.tilt -= this.tilt * q; this.zoom -= this.zoom * q; }
    return { steer: this.steer, gas, brake, drift, orbit: this.orbit, tilt: this.tilt, zoom: this.zoom };
  }
}
