// track.js — the route as data, built from a TRACK DESCRIPTION (src/tracks/*.js, stage 6). No three.js / DOM in here, so it
// also runs headless in node.
//
//   const track = buildTrack(desc);
//   track.desc                             the description it was built from (district dressing, traffic, pills, rivals...)
//   track.shortcuts                        [{ path, sIn, sOut, side }] lanes that leave the main road and come back to it
//   track.opp                              two-way roads: the main road the other way round (the oncoming carriageway's own
//                                          road coordinates: s' = len - s, lat' = -lat). Not in track.paths: nothing locates on it.
//   track.sOf(ref)                         ref = metres | { mark, off } | { z, off } | { start: off } | { finish: off } -> main-road metres
//   track.laps / track.lapLen              lap races on a closed main road (stage 6b on): progress counts every lap
//   roads.main.closed / .widths           STAGE 6b: a closed spline (places on it are points: `at: [x, z]`), and a width that changes along
//                                          it: path.halfAt(s) / path.wallAt(s) (= halfRoad / wall everywhere on the other roads)
//   track.selfCorridor(p, x, z, s)         is (x, z) on ANOTHER stretch of the loop p (one that comes back past the stretch at s)?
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
// (The shape of each route is described in its own file under src/tracks/.)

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
      const P = def.pts, n = P.length, loop = !!def.closed, g = (i) => (loop ? P[((i % n) + n) % n] : P[clamp(i, 0, n - 1)]);
      // phantom end points mirror the last span, so the ends run straight (a closed spline, stage 6b, runs on round instead)
      const ph = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1]];
      for (let i = 0; i < (loop ? n : n - 1); i++) {
        const p0 = loop ? g(i - 1) : i === 0 ? ph(P[0], P[1]) : g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = loop ? g(i + 2) : i === n - 2 ? ph(P[n - 1], P[n - 2]) : g(i + 2);
        const K = Math.max(8, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 1.5));
        for (let k = 0; k < K; k++) {
          const t = k / K, t2 = t * t, t3 = t2 * t;
          const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
          dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
        }
      }
      dense.push(loop ? P[0].slice() : P[n - 1].slice());
      this.closed = loop;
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

  /** STAGE 6b: a road whose width changes along it. zones: [[s0, s1, halfRoad, taper m]] (s1 < s0 = across the seam of a closed road). */
  setWidths(zones) {
    const N = this.n, hr = this.hr = new Float32Array(N + 1).fill(this.halfRoad);
    this.zones = zones;
    for (const [a, b, half, taper = 16] of zones) for (let i = 0; i <= N; i++) {
      const s = i * this.ds, into = this.closed ? ((s - a) % this.len + this.len) % this.len : s - a, span = this.closed ? ((b - a) % this.len + this.len) % this.len : b - a;
      const k = into >= 0 && into <= span ? Math.min(1, into / taper, (span - into) / taper) : 0, e = k * k * (3 - 2 * k);
      if (e > 0) hr[i] = this.halfRoad + (half - this.halfRoad) * e;
    }
    this.halfMin = Math.min(...hr);
  }
  /** Half the carriageway's width at s, and where the shop fronts stand there. */
  halfAt(s) { if (!this.hr) return this.halfRoad; const t = this.wrapS(s) / this.ds, i = Math.min(this.n - 1, Math.floor(t)); return this.hr[i] + (this.hr[i + 1] - this.hr[i]) * (t - i); }
  wallAt(s) { return this.hr ? this.halfAt(s) + this.sidewalk : this.wall; }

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
  curv(s) { const a = this.at(s - 2, _t).h, b = this.at(s + 2, _u).h; return (this.closed && !this.circle ? wrapPi(b - a) : b - a) / 4; }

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

export function buildTrack(desc) {
  const RD = desc.roads, md = RD.main;
  // ---- the main road ------------------------------------------------------------------------------------------
  const main = new Path({ kind: 'main', prio: 0, ...md }, 0);
  const paths = [main];
  const add = (def) => { const p = new Path(def, paths.length); paths.push(p); return p; };
  // a place on the main road by its z (the open roads run down -z) or, stage 6b, by a point [x, z] near it (a loop passes every z twice)
  const sOfZ = (zz) => { let b = 0, bd = 1e18; const pt = Array.isArray(zz); for (let i = 0; i <= main.n; i++) { const d = pt ? (main.px[i] - zz[0]) ** 2 + (main.pz[i] - zz[1]) ** 2 : Math.abs(main.pz[i] - zz); if (d < bd) { bd = d; b = i; } } return b * main.ds; };
  const race = desc.race, laps = main.closed ? Math.max(1, race.laps || 1) : 1;
  const sStart = sOfZ(race.startAt ?? race.startZ), sFinish = main.closed ? sStart : sOfZ(race.finishZ);
  const marks = {};
  for (const k in desc.marks || {}) marks[k] = sOfZ(desc.marks[k]);
  const sGate = marks.gate;

  // ---- a roundabout on the main road (Odeon Circle) -------------------------------------------------------------------
  const ring = RD.ring ? add({ kind: 'ring', prio: 1, oneWay: false, ...RD.ring }) : null;

  // ---- shortcuts: narrow lanes that leave the main road and come back to it further on -----------------------------------
  const shortcuts = (RD.shortcuts || []).map((d) => {
    const sIn = sOfZ(d.from ?? d.fromZ), sOut = sOfZ(d.to ?? d.toZ), j1 = main.at(sIn, {}), j2 = main.at(sOut, {});
    const { fromZ, toZ, from, to, pts, ...rest } = d;
    const path = add({ kind: 'soi', prio: 2, oneWay: true, lanes: [0], ...rest, pts: [[j1.x, j1.z], ...pts, [j2.x, j2.z]] });
    return { path, sIn, sOut, side: d.side || 1, def: d };
  });
  const soi = shortcuts.length ? shortcuts[0].path : null, sJ1 = soi ? shortcuts[0].sIn : -1e9, sJ2 = soi ? shortcuts[0].sOut : -1e9;

  // ---- crossing roads: short, closed off by buildings after a block -----------------------------------------------
  const cross = [];
  const crossAt = (d) => {
    const { name, z: zz, left, right, halfRoad } = d;
    const s = sOfZ(d.at ?? zz), o = main.at(s, {}), c = Math.cos(o.h), sn = Math.sin(o.h), pts = [];
    for (let l = -left; l <= right + 0.01; l += Math.max(10, (left + right) / 6)) pts.push([o.x + c * l, o.z + sn * l]);
    const p = add({ name, kind: 'cross', halfRoad, sidewalk: d.sidewalk ?? 2.4, lanes: [-halfRoad / 2, halfRoad / 2], prio: 3, oneWay: false, capStart: left > 0, capEnd: right > 0, pts, sMain: s, def: d });
    cross.push(p);
    return p;
  };
  for (const d of RD.cross || []) crossAt(d);
  cross.forEach((c) => { if (c.def.mark) marks[c.def.mark] = c.sMain; });
  shortcuts.forEach((q) => { if (q.def.markIn) marks[q.def.markIn] = q.sIn; if (q.def.markOut) marks[q.def.markOut] = q.sOut; });
  marks.finish = sFinish;
  /** A place on the main road: metres | { mark, off } | { z, off } | { start: off } | { finish: off } | { cross: i, off } */
  const sOfRaw = (r) => (typeof r === 'number' ? r : Array.isArray(r) ? sOfZ(r) : r.at !== undefined ? sOfZ(r.at) + (r.off || 0) : r.mark !== undefined ? marks[r.mark] + (r.off || 0) : r.z !== undefined ? sOfZ(r.z) + (r.off || 0)
    : r.start !== undefined ? sStart + r.start : r.finish !== undefined ? sFinish + r.finish : r.cross !== undefined ? cross[r.cross].sMain + (r.off || 0) : 0);
  const sOf = main.closed ? (r) => main.wrapS(sOfRaw(r)) : sOfRaw;
  if (md.widths) main.setWidths(md.widths.map(([a, b, half, taper]) => [sOf(a), sOf(b), half, taper]));

  // ---- zebra crossings on the main road: before every junction, and wherever the description puts one (the traffic's red
  // lights are the same list, in the same order: traffic.js) ----
  const zebras = [];
  for (const q of (desc.traffic && desc.traffic.crossings) || []) { if (q.cross === 'all') for (const c of cross) zebras.push(c.sMain - c.wall - 5); else zebras.push(sOf(q.at)); }

  // ---- two-way main road: the oncoming carriageway has its own road coordinates (the same line, the other way round) ----
  const opp = md.twoWay ? new Path({ ...md, kind: 'main', prio: 0, name: md.name + '-opp', pts: md.pts.slice().reverse() }, -1) : null;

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
      if (Math.abs(r.lat) <= (full ? r.path.wallAt(r.s) : r.path.halfAt(r.s)) + (o.margin || 0)) return r.path;
    }
    return null;
  };
  /** STAGE 6b: a loop comes back past itself. Is (x, z) in ANOTHER stretch of p (more than `win` metres along it from s)? */
  const selfCorridor = (p, x, z, s, win = 45, margin = 0) => {
    if (!p.closed) return false;
    for (const r of near(x, z, _n)) {
      if (r.path !== p) continue;
      let d = Math.abs(r.s - s); if (d > p.len / 2) d = p.len - d;
      return d > win && Math.abs(r.lat) <= p.wallAt(r.s) + margin;
    }
    return false;
  };

  /**
   * The road the tuk-tuk is on: of the roads it is inside, the one that runs most nearly the way it points
   * (so a junction never pulls the steering assists towards the crossing road), with a little stickiness.
   */
  const locate = (x, z, heading = 0, prev = null, out = {}) => {
    let best = null, bs = Infinity, any = null, ad = Infinity;
    for (const r of near(x, z, _n2)) {
      const off = Math.max(0, Math.abs(r.lat) - r.path.wallAt(r.s)) + r.over;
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
    } else { out.path = r.path; out.s = r.s; out.lat = r.lat; out.d = r.d; out.over = r.over; out.inside = !!best; out.off = Math.max(0, Math.abs(r.lat) - r.path.wallAt(r.s)) + r.over; }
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
    const hf = p.halfAt(l.s) - 1; if (p.hr && Math.abs(lane) > hf) lane = 0;
    for (const c of p.lanes) if (Math.abs(c) <= hf && Math.abs(c - l.lat) < Math.abs(lane - l.lat)) lane = c;
    const s = p.closed ? l.s : clamp(l.s, 4, p.len - 6);
    const [wx, wz] = p.w(lane, s);
    let h = p.at(s, _t).h;
    if (!p.oneWay && Math.abs(wrapPi(heading - h)) > Math.PI / 2) h += Math.PI;
    return { x: wx, z: wz, heading: wrapPi(h), path: p, s };
  };

  // ---- race: start, finish, checkpoints --------------------------------------------------------------------
  const lapLen = main.closed ? main.len : 0;
  const raceLen = main.closed ? main.len * laps : sFinish - sStart;
  const byPath = new Map(shortcuts.map((q) => [q.path, q]));
  /** "Main road metres" for a position on the main road or in a shortcut (null anywhere else). */
  const mainS = (loc) => {
    if (loc.path === main) return loc.s;
    const q = byPath.get(loc.path);
    return q ? q.sIn + (loc.s / q.path.len) * (q.sOut - q.sIn) : null;
  };
  // checkpoints are in "race metres": metres from the start line along the main road, every lap counted
  const checkpoints = [];
  if (main.closed) {
    const n = race.checkpoints || 8;
    for (let lap = 0; lap < laps; lap++) for (let k = 1; k <= n; k++) checkpoints.push({ s: sStart + lap * lapLen + (k / n) * lapLen, lap, finish: lap === laps - 1 && k === n, line: k === n });
  } else {
    for (let s = sStart + 90; s < sFinish - 40; s += (raceLen - 90) / (race.checkpoints || 12)) checkpoints.push({ s });
    checkpoints.push({ s: sFinish, finish: true });
  }
  const st0 = main.w(race.startLat || 0, sStart), startH = wrapPi(main.at(sStart, {}).h);

  return {
    desc, id: desc.id, paths, main, ring, soi, cross, shortcuts, opp, sStart, sGate, sFinish, sJ1, sJ2, raceLen, laps, lapLen, sOf, sOfZ,
    zebras, soiLen: soi ? soi.len : 0, mainBetween: sJ2 - sJ1,
    near, inCorridor, selfCorridor, locate, roadHeading, recoverSpot, mainS, checkpoints,
    /** metres raced from the start line (lap races: `lap` = laps completed) */
    raceS: (ms, lap = 0) => (main.closed ? lap * lapLen + ((ms - sStart) % lapLen + lapLen) % lapLen : ms - sStart),
    progress: (loc) => { const s = mainS(loc); return s === null ? null : clamp((s - sStart) / raceLen, 0, 1); },
    start: race.start || { x: st0[0], z: st0[1], heading: startH },
    // landmarks, in "main road metres" (the district dressing themes the stretches between them)
    marks,
  };
}
