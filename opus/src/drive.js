// drive.js — a small three-wheeler model in road space: s along the street, l across it. Springy body roll, a top speed for a short street.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export class Drive {
  constructor(J) { this.R = J.road.R; this.HR = J.road.HR; this.park = J.park; Object.assign(this, { s: 4, l: 1.7, h: 4 / J.road.R, v: 0, steer: 0, spin: 0, roll: 0, rv: 0, pitch: 0, pv: 0, bob: 0, t: 0, hit: 0, acc: 0 }); }
  update(dt, I, cars) {
    const L = 2.34, top = 13.5; this.t += dt; let a = 0; const v0 = this.v;
    if (I.gas) a += v0 < 0 ? 9 : 4.6 * (1 - Math.pow(Math.max(0, v0) / top, 2)); if (I.brake) a -= v0 > .3 ? 9.5 : 3.2 * (1 - clamp(-v0 / 3.5, 0, 1)); if (!I.gas && !I.brake) a -= Math.sign(v0) * Math.min(Math.abs(v0) / Math.max(dt, .001), 1.7 + Math.abs(v0) * .10); this.v = clamp(v0 + a * dt, -3.5, top); if (!I.gas && !I.brake && Math.abs(this.v) < .03) this.v = 0;
    const lock = Math.min(.56, Math.atan(L * 7.6 / Math.max(this.v * this.v, 1))), want = -I.steer * lock; this.steer += clamp(want - this.steer, -2.8 * dt, 2.8 * dt); const w = this.v * Math.tan(this.steer) / L; this.h += w * dt;
    // the wheel lets go: the tuk-tuk drifts back in line with the street
    const rel = this.rel(); if (Math.abs(I.steer) < .05 && this.v > 2 && Math.abs(rel) < .9) this.h -= rel * Math.min(1, dt * 1.3);
    this.s += Math.cos(rel) * this.v * dt / (1 + this.l / this.R); this.l -= Math.sin(rel) * this.v * dt; this.spin += this.v * dt / .255;
    // kerbs, the ends of the stretch, parked and moving vehicles
    const lim = this.HR - .82; if (Math.abs(this.l) > lim) { const over = Math.abs(this.l) - lim; this.l = Math.sign(this.l) * lim; const into = -Math.sin(this.rel()) * this.v * Math.sign(this.l); if (into > 0) { this.h += clamp(this.rel() * -.35, -.05, .05); this.v *= 1 - Math.min(.5, into * .06); if (into > 1.2) this.hit = Math.max(this.hit, Math.min(1, into * .15)); } }
    if (this.s > 127) { this.s = 127; this.v = Math.min(this.v, 0) || (Math.cos(this.rel()) < 0 ? this.v : 0); } if (this.s < -42) { this.s = -42; if (Math.cos(this.rel()) > 0) this.v = Math.max(0, this.v); else this.v = Math.min(0, this.v); }
    for (const [s, l, hl, hw] of [...this.park, ...cars.map((c) => [c.s, c.l, c.hl, c.hw])]) { const ds = this.s - s, dl = this.l - l, ox = hl + 1.5 - Math.abs(ds), oy = hw + .66 - Math.abs(dl); if (ox > 0 && oy > 0) { if (oy < ox) this.l += Math.sign(dl || 1) * oy; else this.s += Math.sign(ds || 1) * ox; if (Math.abs(this.v) > 1) { this.hit = Math.max(this.hit, Math.min(1, Math.abs(this.v) * .08)); this.v *= oy < ox ? .97 : -.12; } } }
    // the body on its springs: leans out of the turn, squats and dives, shivers a little on the tar
    const lat = w * this.v, lon = (this.v - v0) / Math.max(dt, .001); this.rv += ((-lat * .0135 - this.roll) * 70 - this.rv * 9) * dt; this.roll += this.rv * dt; this.pv += ((clamp(lon, -9, 6) * .0052 - this.pitch) * 60 - this.pv * 9) * dt; this.pitch += this.pv * dt; const k = clamp(Math.abs(this.v) / 9, 0, 1); this.bob = k * (Math.sin(this.s * 2.1) * .0035 + Math.sin(this.s * 5.3 + 1) * .0018) + Math.sin(this.t * 58) * .0006; this.hit *= Math.exp(-dt * 6); this.acc = lon;
  }
  rel() { let a = this.h - this.s / this.R; while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
}
