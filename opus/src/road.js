// road.js — the street as a coordinate system: s metres along the bend, l metres right of the middle. Heights and headings of the ground.
export class Road {
  constructor(J) { Object.assign(this, { R: J.road.R, HR: J.road.HR, SW: J.road.SW, KH: J.road.KH, KW: .18 }); this.edge = this.HR + this.SW; }
  /** world position of (s, l), y up */
  at(s, l, y, out) { const a = s / this.R; out.x = -this.R * (1 - Math.cos(a)) + l * Math.cos(a); out.y = y; out.z = -(this.R * Math.sin(a) + l * Math.sin(a)); return out; }
  s(x, z) { return Math.atan2(-z, x + this.R) * this.R; }
  l(x, z) { return Math.hypot(x + this.R, z) - this.R; }
  /** height of the ground: a cambered road, a kerb, the pavement */
  y(l) { const a = Math.abs(l); return a < this.HR ? .05 * (1 - (a / this.HR) ** 2) : this.KH; }
  /** the same, with the kerb rounded off as a rolling tyre feels it */
  tyreY(l) { const a = Math.abs(l), t = Math.max(0, Math.min(1, (a - this.HR + .13) / .2)); return (a < this.HR ? .05 * (1 - (a / this.HR) ** 2) : 0) * (1 - t) + this.KH * t * t * (3 - 2 * t); }
}
