// input.js — two thumbs (a steering pad with DRIFT above it on the left, gas and brake on the right), a drag anywhere else to look round, and the keyboard.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export class Controls {
  constructor(cv) {
    this.k = {}; this.pad = 0; this.gas = this.brake = this.driftBtn = false; this.orbit = 0; this.tilt = 0; this.zoom = 0; this.steer = 0; this.looking = null; this.idle = 9; const $ = (i) => document.getElementById(i);
    addEventListener('keydown', (e) => { this.k[e.code] = 1; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.code === 'KeyC') { this.orbit = this.tilt = this.zoom = 0; } }); addEventListener('keyup', (e) => { delete this.k[e.code]; });
    addEventListener('blur', () => { this.k = {}; this.gas = this.brake = this.driftBtn = false; this.pad = 0; this.knob(0); }); addEventListener('contextmenu', (e) => e.preventDefault());
    const hold = (id, on) => { const b = $(id); const up = () => { on(false); b.classList.remove('on'); }; b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); on(true); b.classList.add('on'); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up); };
    hold('gas', (v) => (this.gas = v)); hold('brake', (v) => (this.brake = v)); this.thumb($('pad'), $('drift'));
    cv.addEventListener('pointerdown', (e) => { this.looking = { id: e.pointerId, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => { const l = this.looking; if (!l || l.id !== e.pointerId) return; this.orbit -= (e.clientX - l.x) / innerWidth * 5.2; this.tilt = clamp(this.tilt + (e.clientY - l.y) / innerHeight * 1.5, -.47, .55); l.x = e.clientX; l.y = e.clientY; this.idle = 0; });
    for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => (this.looking = null)); cv.addEventListener('wheel', (e) => { this.zoom = clamp(this.zoom + e.deltaY * .004, -2.9, 3); e.preventDefault(); }, { passive: false });
  }
  /** the left thumb steers; sliding it up on to DRIFT (or starting there) lets the tail out while it goes on steering */
  thumb(pad, dr) {
    this.kn = document.getElementById('knob'); let id = null, x0 = 0; const other = new Set(); const set = (v) => { this.driftBtn = v; dr.classList.toggle('on', v); };
    const mv = (e) => { const v = clamp((e.clientX - x0) / this.span, -1, 1); this.pad = Math.sign(v) * Math.pow(Math.abs(v), 1.25); this.knob(v); if (!other.size) { const r = pad.getBoundingClientRect(); set(e.clientY < r.top + (this.driftBtn ? 10 : -2)); } };
    const down = (e) => { e.preventDefault(); if (id !== null) { if (e.currentTarget === dr) { other.add(e.pointerId); dr.setPointerCapture(e.pointerId); set(true); } return; } id = e.pointerId; e.currentTarget.setPointerCapture(id); const r = pad.getBoundingClientRect(); x0 = clamp(e.clientX, r.left + r.width * .3, r.right - r.width * .3); this.span = r.width * .36; pad.classList.add('on'); mv(e); };
    const up = (e) => { if (other.delete(e.pointerId)) { if (!other.size) set(false); return; } if (e.pointerId !== id) return; id = null; this.pad = 0; this.knob(0); pad.classList.remove('on'); if (!other.size) set(false); };
    for (const el of [pad, dr]) { el.addEventListener('pointerdown', down); el.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); }); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, up); }
  }
  knob(v) { this.kn.style.transform = `translateX(${v * 100}%)`; }
  poll(dt) {
    const k = this.k, key = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0), want = key || this.pad; this.steer += clamp(want - this.steer, -7 * dt, 7 * dt); const gas = this.gas || !!(k.ArrowUp || k.KeyW), brake = this.brake || !!(k.ArrowDown || k.KeyS), drift = this.driftBtn || !!k.Space; if (k.KeyQ) this.orbit += 1.8 * dt; if (k.KeyE) this.orbit -= 1.8 * dt;
    this.idle += dt; if (gas && !this.looking && this.idle > .8) { this.orbit = Math.atan2(Math.sin(this.orbit), Math.cos(this.orbit)); const q = 1 - Math.exp(-dt * 2.2); this.orbit -= this.orbit * q; this.tilt -= this.tilt * q; this.zoom -= this.zoom * q; }
    return { steer: this.steer, gas, brake, drift, orbit: this.orbit, tilt: this.tilt, zoom: this.zoom };
  }
}
