// drive.js — the Neon Tiger in road space. A path (s, l, heading h) that turns as it always did, and a body that may hang off it:
// the tail swings out in a drift (beta), a held turn at speed lifts the inside wheel (lift), a knock shoves it sideways (ks, kl) and dies away.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const TUK = { im: 1 / 520, circles: [[1.18, .44], [.25, .64], [-.90, .68]], reach: 1.75 };
export class Drive {
  constructor(J, road) {
    this.road = road; this.R = J.road.R; this.HR = J.road.HR;
    Object.assign(this, { s: 4, l: 1.7, h: 4 / J.road.R, v: 0, steer: 0, spin: 0, spinF: 0, roll: 0, rv: 0, pitch: 0, pv: 0, bob: 0, t: 0, hit: 0, acc: 0 }); // as in the first version
    Object.assign(this, { beta: 0, bv: 0, dr: 0, lift: 0, liftT: -1, liftS: 0, hold: 0, cool: 0, ks: 0, kl: 0, kh: 0, up: 0, push: 0, y: 0, gp: 0, gr: 0, solid: 0, stuck: 0, scrape: 0, slip: 0, free: 0, dir: 0, tries: 0, back: 0, ease: 0 });
  }
  rel() { return wrap(this.h - this.s / this.R); }
  /** heading of the body, not of the path */
  get yaw() { return this.h + this.beta; }
  /** forward direction of the body in (s, l) */
  fwd() { const a = wrap(this.yaw - this.s / this.R); return [Math.cos(a), -Math.sin(a)]; }
  /** velocity in (s, l) */
  vel() { const r = this.rel(); return [Math.cos(r) * this.v + this.ks, -Math.sin(r) * this.v + this.kl]; }
  update(dt, I, world) { const n = Math.max(1, Math.ceil(dt * 60 - .01)); this.hit *= Math.exp(-dt * 6); for (let i = 0; i < n; i++) this.step(dt / n, I, world); }
  step(dt, I, world) {
    const L = 2.34, top = 13.5, v0 = this.v; this.t += dt; let a = 0;
    if (I.gas) a += v0 < 0 ? 9 : 4.6 * (1 - Math.pow(Math.max(0, v0) / top, 2));
    if (I.brake) a -= v0 > .3 ? 9.5 : 3.2 * (1 - clamp(-v0 / 3.5, 0, 1));
    if (!I.gas && !I.brake) a -= Math.sign(v0) * Math.min(Math.abs(v0) / Math.max(dt, .001), 1.7 + Math.abs(v0) * .10);
    a -= this.dr * Math.abs(this.beta) * v0 * .20; // sliding sideways costs a little
    this.v = clamp(v0 + a * dt, -3.5, top); if (!I.gas && !I.brake && Math.abs(this.v) < .03) this.v = 0;
    // ---- turning: the lock closes with speed; in a drift the path bends harder and the tail hangs out
    const lock = Math.min(.56, Math.atan(L * 7.6 / Math.max(this.v * this.v, 1))), want = -I.steer * lock; this.steer += clamp(want - this.steer, -2.8 * dt, 2.8 * dt);
    const drift = I.drift && this.v > (this.dr > .1 ? 2.2 : 3.6) ? 1 : 0; this.dr += (drift - this.dr) * (1 - Math.exp(-dt * (drift ? 7 : 3.6)));
    const wGrip = this.v * Math.tan(this.steer) / L, wSlide = -I.steer * Math.min(1.45, 10.2 / Math.max(this.v, 1)) * clamp(this.v / 4, 0, 1), w = wGrip + (wSlide - wGrip) * this.dr * drift; this.h += w * dt;
    const bt = drift ? -I.steer * (.34 + .30 * Math.abs(I.steer)) * clamp(this.v / 8, .35, 1) : 0, b0 = this.beta; this.bv += ((bt - this.beta) * (drift ? 34 : 24) - this.bv * (drift ? 10.5 : 9.6)) * dt; this.beta = clamp(this.beta + this.bv * dt, -.8, .8);
    if (!drift) this.h -= (this.beta - b0) * .42; // grip comes back: the path swings part of the way to where the nose points
    this.slip = Math.abs(this.v * Math.sin(this.beta)) + Math.abs(this.kl) * .6;
    // the wheel lets go: the tuk-tuk drifts back in line with the street
    const rel = this.rel(); if (Math.abs(I.steer) < .05 && this.v > 2 && Math.abs(rel) < .9 && this.dr < .4) this.h -= rel * Math.min(1, dt * 1.3);
    this.h += this.kh * dt; this.kh *= Math.exp(-dt * 7);
    const [vs, vl] = this.vel(), l0 = this.l; this.s += vs * dt / (1 + this.l / this.R); this.l += vl * dt; const kd = Math.exp(-dt * 5.5); this.ks *= kd; this.kl *= kd;
    this.spin += this.v * dt / .255; this.spinF += this.v * dt / .235;
    // ---- the kerb: brushing it slides you along as before; turn into it on purpose and the wheels climb
    const lim = this.HR - .82, side = Math.sign(this.l), al = Math.abs(this.l);
    if (al < lim - .05) { this.up = 0; this.push = 0; }
    if (!this.up && al > lim) {
      const into = -Math.sin(this.rel()) * this.v * side, ang = Math.asin(clamp(into / Math.max(Math.abs(this.v), .1), -1, 1)); this.push = I.steer * side > .45 && into > .15 ? this.push + dt : Math.max(0, this.push - dt * 2);
      if ((ang > .21 && Math.abs(this.v) > 1.2) || this.push > .42 || Math.abs(l0) > lim + .4) { this.up = side; this.push = 0; if (world) world.kerb(Math.abs(into)); this.v *= .97; }
      else { this.l = side * lim; if (into > 0) { this.h += clamp(this.rel() * -.35, -.05, .05) * dt * 60; this.v *= 1 - Math.min(.5, into * .06) * Math.min(1, dt * 60); if (into > 1.2) this.hit = Math.max(this.hit, Math.min(1, into * .15)); } if (this.kl * side > 0) this.kl = 0; }
    }
    // the ends of the stretch
    if (this.s > 127) { this.s = 127; this.v = Math.min(this.v, 0) || (Math.cos(this.rel()) < 0 ? this.v : 0); } if (this.s < -42) { this.s = -42; if (Math.cos(this.rel()) > 0) this.v = Math.max(0, this.v); else this.v = Math.min(0, this.v); }
    const end = (this.s >= 127 && Math.cos(this.rel()) > -.2) || (this.s <= -42 && Math.cos(this.rel()) < .2); this.solid = 0; if (world) world.collide(this, dt, I); if (end) { this.solid = 1; this.free = (Math.sign(this.l) || 1) * (this.s > 0 ? 1 : -1); } // the end of the street turns you round
    this.unstick(dt, I); this.lifting(dt, I, w); this.springs(dt, v0, w);
  }
  /** nose against something that will not move and the gas still on: turn away from it; if that is not enough, back off a little and try again, the other way if need be */
  unstick(dt, I) {
    if (this.back > 0) { this.back -= dt; this.v = Math.max(this.v - 9 * dt, -2.4); this.h += this.dir * 1.0 * dt; if (this.back <= 0 || !I.gas) { this.back = 0; this.v = 0; } return; }
    const held = this.solid && Math.abs(this.v) < 1.7 && I.gas; if (held) { if (!this.stuck) { if (!this.dir || !this.tries) this.dir = Math.abs(I.steer) > .2 ? -Math.sign(I.steer) : this.free || 1; } this.stuck += dt; this.ease = 0; } else if (this.stuck) { this.ease += dt; if (this.ease > .35) this.stuck = 0; } if (this.v > 3.2) { this.tries = 0; this.dir = 0; }
    if (this.stuck > .10 && held) { if (Math.abs(I.steer) > .4) this.dir = -Math.sign(I.steer); this.h += this.dir * 1.9 * dt; if (this.stuck > .3 && !this.up && Math.abs(this.l) > this.HR - .9) this.up = Math.sign(this.l); }
    if (this.stuck > 1.15) { this.stuck = 0; this.back = .6 + .3 * Math.min(4, this.tries); if (++this.tries % 2 === 0) this.dir *= -1; }
  }
  /** a long hard turn at speed lifts the inside wheel; it always comes down again by itself */
  lifting(dt, I, w) {
    this.cool -= dt; const hard = Math.abs(I.steer) > .82 && this.v > 8 && this.dr < .15 && !this.up && !this.solid; this.hold = hard ? this.hold + dt : 0;
    if (this.liftT < 0 && this.hold > .42 && this.cool <= 0) { this.liftT = 0; this.liftS = Math.sign(w); }
    if (this.liftT >= 0) { this.liftT += dt; if ((!hard || Math.sign(w) !== this.liftS) && this.liftT < .95) this.liftT = .95; const t = this.liftT, e = t < .95 ? Math.min(1, t / .42) : Math.max(0, 1 - (t - .95) / .5), k = e * e * (3 - 2 * e); this.lift = this.liftS * k * (.25 + .02 * Math.sin(t * 9)); if (t > 1.45) { this.liftT = -1; this.lift = 0; this.cool = 3.2; this.landed = 1; this.pv += .25; this.rv += this.liftS * .5; } }
  }
  /** the body on its springs: leans out of the turn, squats and dives, shivers on the tar, rides up kerbs */
  springs(dt, v0, w) {
    const lat = w * this.v, lon = (this.v - v0) / Math.max(dt, .001); this.rv += ((-lat * .0135 + this.bv * .02 - this.roll) * 70 - this.rv * 9) * dt; this.roll = clamp(this.roll + this.rv * dt, -.16, .16); this.pv += ((clamp(lon, -9, 6) * .0052 - this.pitch) * 60 - this.pv * 9) * dt; this.pitch = clamp(this.pitch + this.pv * dt, -.12, .12); this.acc = lon;
    const k = clamp(Math.abs(this.v) / 9, 0, 1); this.bob = k * (Math.sin(this.s * 2.1) * .0035 + Math.sin(this.s * 5.3 + 1) * .0018) + Math.sin(this.t * 58) * .0006;
    const [f, g] = this.fwd(), Y = (z, x) => this.road.tyreY(this.l + g * z + f * x), yf = Y(1.42, 0), yr = Y(-.92, .63), yl = Y(-.92, -.63), rear = (yr + yl) / 2, q = 1 - Math.exp(-dt * 20);
    this.y += (rear + (yf - rear) * .393 - this.y) * q; this.gp += (Math.atan2(yf - rear, 2.34) - this.gp) * q; this.gr += (Math.atan2(yr - yl, 1.26) - this.gr) * q;
  }
  /** take a knock: n points from the obstacle to us; the other body gives way by its share of the weight. Returns the impulse. */
  knock(ns, nl, pen, vo, im2, e, arm = 0) {
    const im = TUK.im, sh = im / (im + im2); this.s += ns * pen * sh; this.l += nl * pen * sh; const [us, ul] = this.vel(), vn = (us - vo[0]) * ns + (ul - vo[1]) * nl; if (vn >= 0) return 0;
    const J = -(1 + e) * vn / (im + im2), r = this.rel(), fs = Math.cos(r), fl = -Math.sin(r), ds = ns * J * im, dl = nl * J * im, along = ds * fs + dl * fl; const was = this.v; this.v += along; if (was > 0 && this.v < -1.6) this.v = -1.6; if (was < 0 && this.v > 1) this.v = 1;
    this.ks = clamp(this.ks + (ds - along * fs) * .7, -3, 3); this.kl = clamp(this.kl + (dl - along * fl) * .7, -3, 3); this.kh = clamp(this.kh + arm * J * im * .10, -.8, .8); return J;
  }
}
