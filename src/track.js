// track.js — STAGE 2: the Yaowarat route as data. No three.js / DOM in here, so it also runs headless in node.
//
//   const track = buildTrack();
//   track.main / .soi / .ring / .cross[]   paths (centre lines sampled every ~1 m)
//   path.at(s) -> { x, z, h }              point + heading at `s` metres along the path
//   path.w(lat, s) -> [x, z]               `lat` metres to the right of the centre line
//   track.locate(x, z, heading, prev)      which road is this on? -> { path, s, lat, h, d, inside }
//   track.roadHeading(x, z, heading)       direction of the road here (steering assists, recovery, camera)
//   track.recoverSpot(x, z, heading)       nearest lane centre, facing along the road
//   track.progress(loc)                    0..1 from the start line to the finish (Soi Texas counts)
//   track.checkpoints                      [{ s }] in "main road metres"; both routes pass every one
//
// Axes: +X right, -Z forward at the start line (world origin). heading 0 = -Z, + = towards +X.
// The shape: Odeon Circle + the Chinatown Gate, then Yaowarat's "dragon" west: a long belly to the left, back to
// the right, and a last left-hander down to Saphan Han. Phadung Dao (Soi Texas) cuts straight across the belly.
// Distances are compressed (the real road is ~1.5 km; this is ~1.4 km of driving), the order of things is real:
// gate -> Soi Texas -> Plaeng Nam -> Mangkon -> Ratchawong -> Chakkrawat / Saphan Han.

export const wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

class Path {
  /**
   * def: { name, kind: 'main' | 'soi' | 'cross' | 'ring', pts: [[x, z], ...] | circle: { x, z, r },
   *        halfRoad, sidewalk, lanes: [lat, ...], prio (lower wins where pavements meet), oneWay, capStart, capEnd }
   */
  constructor(def, index) {
    Object.assign(this, def);
    this.index = index;
    this.wall = this.halfRoad + this.sidewalk; // where the shop fronts stand
    let dense = [];
    if (def.circle) {
      const c = def.circle, n = Math.ceil(c.r * 6.283 / 0.5);
      for (let i = 0; i <= n; i++) { const a = -(i / n) * Math.PI * 2 - Math.PI / 2; dense.push([c.x + Math.cos(a) * c.r, c.z + Math.sin(a) * c.r]); }
      this.closed = true;
    } else {
      const P = def.pts, n = P.length, g = (i) => P[clamp(i, 0, n - 1)];
      // phantom end points mirror the last span, so the ends run straight
      const ph = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1]];
      for (let i = 0; i < n - 1; i++) {
        const p0 = i === 0 ? ph(P[0], P[1]) : g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = i === n - 2 ? ph(P[n - 1], P[n - 2]) : g(i + 2);
        const K = Math.max(8, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 1.5));
        for (let k = 0; k < K; k++) {
          const t = k / K, t2 = t * t, t3 = t2 * t;
          const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
          dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
        }
      }
      dense.push(P[n - 1].slice());
    }
    // resample at an even ~1 m
    const cum = [0];
    for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
    const L = cum[cum.length - 1], N = Math.max(2, Math.round(L));
    this.len = L; this.n = N; this.ds = L / N;
    this.px = new Float32Array(N + 1); this.pz = new Float32Array(N + 1); this.hd = new Float32Array(N + 1);
    for (let i = 0, j = 0; i <= N; i++) {
      const s = Math.min(L, i * this.ds);
      while (j < dense.length - 2 && cum[j + 1] < s) j++;
      const f = clamp((s - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), 0, 1);
      this.px[i] = dense[j][0] + (dense[j + 1][0] - dense[j][0]) * f; this.pz[i] = dense[j][1] + (dense[j + 1][1] - dense[j][1]) * f;
    }
    if (this.closed) { this.px[N] = this.px[0]; this.pz[N] = this.pz[0]; }
    let prev = 0;
    for (let i = 0; i <= N; i++) {
      let a = i === 0 ? (this.closed ? N - 1 : 0) : i - 1, b = i === N ? (this.closed ? 1 : N) : i + 1;
      let h = Math.atan2(this.px[b] - this.px[a], -(this.pz[b] - this.pz[a]));
      if (i > 0) h = prev + wrapPi(h - prev); // unwrapped, so it interpolates
      this.hd[i] = prev = h;
    }
  }

  wrapS(s) { return this.closed ? ((s % this.len) + this.len) % this.len : clamp(s, 0, this.len); }

  /** Point and heading at s (metres along the path). */
  at(s, out = {}) {
    s = this.wrapS(s);
    const t = s / this.ds, i = Math.min(this.n - 1, Math.floor(t)), f = t - i;
    out.x = this.px[i] + (this.px[i + 1] - this.px[i]) * f; out.z = this.pz[i] + (this.pz[i + 1] - this.pz[i]) * f;
    out.h = this.hd[i] + (this.hd[i + 1] - this.hd[i]) * f;
    return out;
  }
  /** World [x, z] of the point `lat` metres right of the centre line at s. (s may run past the ends: straight on.) */
  w(lat, s) {
    const o = this.at(s, _t), c = Math.cos(o.h), sn = Math.sin(o.h);
    let x = o.x + c * lat, z = o.z + sn * lat;
    if (!this.closed) { const over = s < 0 ? s : s > this.len ? s - this.len : 0; x += sn * over; z -= c * over; }
    return [x, z];
  }
  /** Signed curvature (1/m, + = bending right). */
  curv(s) { const a = this.at(s - 2, _t).h, b = this.at(s + 2, _u).h; return (b - a) / 4; }

  /** Closest point on the path near sample i. -> { s, lat, d, over } (over = metres beyond an open end). */
  project(x, z, i, out) {
    let best = Infinity, bs = 0, bl = 0, bo = 0;
    for (let k = Math.max(0, i - 2); k < Math.min(this.n, i + 2); k++) {
      const ax = this.px[k], az = this.pz[k], dx = this.px[k + 1] - ax, dz = this.pz[k + 1] - az, l2 = dx * dx + dz * dz || 1e-9;
      const tr = ((x - ax) * dx + (z - az) * dz) / l2, t = clamp(tr, 0, 1);
      const qx = ax + dx * t - x, qz = az + dz * t - z, d2 = qx * qx + qz * qz;
      if (d2 < best) {
        best = d2; bs = (k + t) * this.ds;
        const l = Math.sqrt(l2);
        bl = ((x - ax) * -dz + (z - az) * dx) / l; // + = right of the direction of travel
        bo = !this.closed && ((k === 0 && tr < 0) || (k === this.n - 1 && tr > 1)) ? Math.abs((tr < 0 ? tr : tr - 1) * l) : 0;
      }
    }
    out.path = this; out.s = bs; out.lat = bl; out.d = Math.sqrt(best); out.over = bo;
    return out;
  }
}
const _t = {}, _u = {};

export function buildTrack() {
  const defs = [];
  // ---- Yaowarat Road: one-way, four lanes ----------------------------------------------------------------
  defs.push({
    name: 'yaowarat', kind: 'main', halfRoad: 7, sidewalk: 3, lanes: [-5.25, -1.75, 1.75, 5.25], prio: 0, oneWay: true, capStart: true, capEnd: true,
    pts: [[0, 48], [0, 0], [0, -80], [-4, -160], [-24, -262], [-70, -380], [-118, -470], [-134, -545], [-122, -625], [-80, -720], [-30, -800],
      [5, -870], [22, -950], [14, -1040], [-12, -1120], [-45, -1200], [-72, -1290], [-88, -1372]],
  });
  const main = new Path(defs[0], 0);
  const paths = [main];
  const add = (def) => { const p = new Path(def, paths.length); paths.push(p); return p; };
  const sOfZ = (zz) => { let b = 0, bd = 1e9; for (let i = 0; i <= main.n; i++) { const d = Math.abs(main.pz[i] - zz); if (d < bd) { bd = d; b = i; } } return b * main.ds; };
  const sStart = sOfZ(0), sGate = sOfZ(-40), sFinish = sOfZ(-1290);

  // ---- Odeon Circle: the roundabout the gate stands in ---------------------------------------------------------
  const ring = add({ name: 'odeon', kind: 'ring', circle: { x: 0, z: -40, r: 14 }, halfRoad: 13, sidewalk: 3, lanes: [-6, 0, 6], prio: 1, oneWay: false });

  // ---- Phadung Dao / Soi Texas: the narrow seafood lane that cuts across the belly ----------------------------------
  const sJ1 = sOfZ(-262), sJ2 = sOfZ(-826);
  const j1 = main.at(sJ1, {}), j2 = main.at(sJ2, {});
  const soi = add({
    name: 'soi-texas', kind: 'soi', halfRoad: 3.4, sidewalk: 1.3, lanes: [0], prio: 2, oneWay: true,
    pts: [[j1.x, j1.z], [2, -293], [12, -340], [14, -420], [10, -520], [2, -620], [-8, -700], [-10, -760], [j2.x, j2.z]],
  });

  // ---- crossing roads: short, closed off by buildings after a block -----------------------------------------------
  const cross = [];
  const crossAt = (name, zz, left, right, halfRoad) => {
    const s = sOfZ(zz), o = main.at(s, {}), c = Math.cos(o.h), sn = Math.sin(o.h), pts = [];
    for (let l = -left; l <= right + 0.01; l += Math.max(10, (left + right) / 6)) pts.push([o.x + c * l, o.z + sn * l]);
    const p = add({ name, kind: 'cross', halfRoad, sidewalk: 2.4, lanes: [-halfRoad / 2, halfRoad / 2], prio: 3, oneWay: false, capStart: left > 0, capEnd: right > 0, pts, sMain: s });
    cross.push(p);
    return p;
  };
  crossAt('plaeng-nam', -545, 78, 0, 4.6);
  crossAt('mangkon', -912, 72, 72, 5);
  crossAt('ratchawong', -1082, 84, 84, 6.4);

  // ---- spatial hash of every sample -------------------------------------------------------------------------
  const CELL = 16, grid = new Map(), key = (i, j) => i * 4096 + j;
  for (const p of paths) for (let i = 0; i <= p.n; i++) {
    const k = key(Math.floor(p.px[i] / CELL) + 2048, Math.floor(p.pz[i] / CELL) + 2048);
    let a = grid.get(k); if (!a) grid.set(k, a = []);
    a.push(p.index, i);
  }
  const bestI = new Int32Array(paths.length), bestD = new Float64Array(paths.length);
  const pool = paths.map(() => ({}));
  /** Every path that passes near (x, z): [{ path, s, lat, d, over }]. The array and its items are reused. */
  const near = (x, z, out = []) => {
    out.length = 0; bestD.fill(Infinity);
    const ci = Math.floor(x / CELL) + 2048, cj = Math.floor(z / CELL) + 2048;
    for (let i = ci - 2; i <= ci + 2; i++) for (let j = cj - 2; j <= cj + 2; j++) {
      const a = grid.get(key(i, j)); if (!a) continue;
      for (let k = 0; k < a.length; k += 2) {
        const p = paths[a[k]], dx = p.px[a[k + 1]] - x, dz = p.pz[a[k + 1]] - z, d = dx * dx + dz * dz;
        if (d < bestD[a[k]]) { bestD[a[k]] = d; bestI[a[k]] = a[k + 1]; }
      }
    }
    for (let k = 0; k < paths.length; k++) if (bestD[k] < Infinity) out.push(paths[k].project(x, z, bestI[k], pool[k]));
    return out;
  };
  const _n = [], _n2 = [];
  /**
   * Is (x, z) on some road? `road`: only the carriageway counts (else the pavements too); `margin` widens the test.
   * `except`: ignore this path. `above`: with `road`, paths of a lower `prio` number than this also count with their pavements.
   */
  const inCorridor = (x, z, o = {}) => {
    for (const r of near(x, z, _n)) {
      if (r.path === o.except || r.over > 0.5) continue;
      const full = !o.road || (o.above !== undefined && r.path.prio < o.above);
      if (Math.abs(r.lat) <= (full ? r.path.wall : r.path.halfRoad) + (o.margin || 0)) return r.path;
    }
    return null;
  };

  /**
   * The road the tuk-tuk is on: of the roads it is inside, the one that runs most nearly the way it points
   * (so a junction never pulls the steering assists towards the crossing road), with a little stickiness.
   */
  const locate = (x, z, heading = 0, prev = null, out = {}) => {
    let best = null, bs = Infinity, any = null, ad = Infinity;
    for (const r of near(x, z, _n2)) {
      const off = Math.max(0, Math.abs(r.lat) - r.path.wall) + r.over;
      if (off < ad) { ad = off; any = r; }
      if (off > 1.5) continue;
      const hh = r.path.at(r.s, _t).h;
      let dh = Math.abs(wrapPi(heading - hh)); if (dh > Math.PI / 2) dh = Math.PI - dh; // either way along it
      const sc = dh + Math.abs(r.lat) * 0.012 + off * 0.2 - (r.path === prev ? 0.16 : 0) + (r.path.kind === 'ring' ? 0.12 : 0);
      if (sc < bs) { bs = sc; best = r; }
    }
    const r = best || any;
    if (!r) { // far from everything: fall back to the main road's nearest sample
      let bi = 0, bd = Infinity;
      for (let i = 0; i <= main.n; i += 4) { const d = (main.px[i] - x) ** 2 + (main.pz[i] - z) ** 2; if (d < bd) { bd = d; bi = i; } }
      main.project(x, z, bi, out); out.inside = false; out.off = out.d;
    } else { out.path = r.path; out.s = r.s; out.lat = r.lat; out.d = r.d; out.over = r.over; out.inside = !!best; out.off = Math.max(0, Math.abs(r.lat) - r.path.wall) + r.over; }
    let h = out.path.at(out.s, _t).h;
    if (!out.path.oneWay && Math.abs(wrapPi(heading - h)) > Math.PI / 2) h += Math.PI; // two-way: the way it is going
    out.h = wrapPi(h);
    return out;
  };
  const _l = {};
  const roadHeading = (x, z, heading = 0, prev = null) => locate(x, z, heading, prev, _l).h;
  /** Where a rolled tuk-tuk is put back: the nearest lane centre of the road it is on, facing along it. */
  const recoverSpot = (x, z, heading = 0, prev = null) => {
    const l = locate(x, z, heading, prev, {}), p = l.path;
    let lane = p.lanes[0];
    for (const c of p.lanes) if (Math.abs(c - l.lat) < Math.abs(lane - l.lat)) lane = c;
    const s = p.closed ? l.s : clamp(l.s, 4, p.len - 6);
    const [wx, wz] = p.w(lane, s);
    let h = p.at(s, _t).h;
    if (!p.oneWay && Math.abs(wrapPi(heading - h)) > Math.PI / 2) h += Math.PI;
    return { x: wx, z: wz, heading: wrapPi(h), path: p, s };
  };

  // ---- race: start, finish, checkpoints --------------------------------------------------------------------
  const raceLen = sFinish - sStart;
  /** "Main road metres" for a position on the main road or in Soi Texas (null anywhere else). */
  const mainS = (loc) => (loc.path === main ? loc.s : loc.path === soi ? sJ1 + (loc.s / soi.len) * (sJ2 - sJ1) : null);
  const checkpoints = [];
  for (let s = sStart + 90; s < sFinish - 40; s += (raceLen - 90) / 12) checkpoints.push({ s });
  checkpoints.push({ s: sFinish, finish: true });

  return {
    paths, main, ring, soi, cross, sStart, sGate, sFinish, sJ1, sJ2, raceLen,
    soiLen: soi.len, mainBetween: sJ2 - sJ1,
    near, inCorridor, locate, roadHeading, recoverSpot, mainS, checkpoints,
    progress: (loc) => { const s = mainS(loc); return s === null ? null : clamp((s - sStart) / raceLen, 0, 1); },
    start: { x: 0, z: 0, heading: 0 },
    // landmarks, in "main road metres" (city.js themes the stretches between them)
    marks: { gate: sGate, soiTexas: sJ1, plaengNam: cross[0].sMain, soiEnd: sJ2, mangkon: cross[1].sMain, ratchawong: cross[2].sMain, finish: sFinish },
  };
}
