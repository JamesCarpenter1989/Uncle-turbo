// score.js — STAGE 4: style points. No DOM in here: it pushes events, hud.js shows them.
//
//   const score = createScore(track, traffic, rivals);   (stage 5: rivals.list counts for near misses like the traffic does)
//   score.reset(mode)
//   score.update(dt, ctrl, loc, ms, game, events)   ms = "main road metres" (null off the route). Pushes { type: 'score', ... }.
//   score.add(kind, pts, events)                     a bonus from outside (a pill used)
//   score.crash(events)                              main.js: the tuk-tuk hit something hard / rolled over
//   score.points / .mult / .comboLeft / .counts { near, red, clean, ... }
//   score.finish(time) -> { points, timeBonus, total }
//
// The rules (RULES, live at window.__UT.RULES):
//   NEAR MISS     pass a moving vehicle within `nearGap` m of its side, at least `nearSpeed` m/s faster (or head-on), no touch
//   CUT UP        ...and it then has to brake for the tuk-tuk (the driver's own v.plT, traffic.js)         + bonus
//   TWO WHEELS    points per second on two wheels (after 0.4 s), paid when it lands on three again
//   DRIFT         points per second sideways above 6 m/s, paid when the slide ends
//   RAN A RED     cross a stop line while it is red
//   YABA          a pill used
//   CLEAN         a checkpoint section (race) / 150 m (free drive) without hitting anything
//   RAM           (stage 5) barge a rival: a few points, once every couple of seconds per rival; no combo lost
//   POSITION      (stage 5) the finishing place pays RULES.position[place - 1]
//   COMBO         every bonus raises the multiplier (x1..x8) for `comboTime` s; a crash drops it to x1 and voids the
//                 two-wheel / drift bonus being built.
export const RULES = {
  near: 100, nearGap: 1.15, nearSpeed: 3.5, cutUp: 60, headOn: 1.5, // (headOn: x for a near miss with oncoming traffic, two-way roads)
  twoWheel: 80, twoWheelMin: 0.4,
  drift: 50, driftMin: 0.5, driftSpeed: 6,
  red: 250, pill: 150, clean: 200, cleanFree: 150,
  ram: 80, ramHard: 140,     // stage 5: shoving a rival
  position: [3000, 2000, 1200, 700, 300, 0], // stage 5: 1st..6th
  comboTime: 6, comboMax: 8,
  crashDv: 2.6,              // m/s of sudden velocity change that counts as a crash
  timeBonus: 25, timePar: 150, // race finish: points per second under par (a track sets its own par: desc.race.par)
};
const PL_HW = 0.72, PL_HL = 1.63;

export function createScore(track, traffic, rivals = null) {
  const main = track.main, PAR = track.desc.race.par ?? RULES.timePar, twoWay = !!track.opp;
  let mode = 'race', prevMs = null, cleanFrom = 0, cleanOk = true, tw = 0, twOn = false, dr = 0, drOn = false, crashCd = 0;
  const seen = new Map(); // vehicle -> { side, f, cd, gap, pend }
  const api = {
    RULES, points: 0, mult: 1, comboLeft: 0, best: 0, crashes: 0,
    counts: { near: 0, cutUp: 0, twoWheel: 0, drift: 0, red: 0, pill: 0, clean: 0, ram: 0 },
    reset(m = 'race') {
      mode = m; api.points = 0; api.mult = 1; api.comboLeft = 0; api.crashes = 0;
      for (const k in api.counts) api.counts[k] = 0;
      prevMs = null; cleanFrom = 0; cleanOk = true; tw = dr = 0; twOn = drOn = false; crashCd = 0; seen.clear();
    },
    add(kind, base, ev, o = {}) {
      const pts = Math.round(base * api.mult / 10) * 10;
      api.points += pts; api.counts[kind] = (api.counts[kind] || 0) + 1;
      ev.push({ type: 'score', kind, pts, mult: api.mult, ...o });
      if (api.mult < RULES.comboMax) api.mult++;
      api.comboLeft = RULES.comboTime;
      return pts;
    },
    crash(ev) {
      if (crashCd > 0) return;
      crashCd = 0.8; api.crashes++; cleanOk = false; tw = dr = 0; twOn = drOn = false;
      for (const s of seen.values()) { s.pend = 0; s.cd = 2; s.headOn = false; }
      const lost = api.mult > 1;
      api.mult = 1; api.comboLeft = 0;
      ev.push({ type: 'crash', lost });
    },
    update(dt, ctrl, loc, ms, game, ev) {
      if (crashCd > 0) crashCd -= dt;
      const live = game.state === 'racing' || game.state === 'free';
      if (!live) return;
      if (api.comboLeft > 0 && (api.comboLeft -= dt) <= 0 && api.mult > 1) { api.mult = 1; ev.push({ type: 'comboEnd' }); }
      const px = ctrl.x, pz = ctrl.z, vx = ctrl.vx, vz = ctrl.vz, ph = ctrl.heading, sp = Math.hypot(vx, vz);
      // ---- near misses: each mover close by, in ITS frame (f = ahead of it, l = to its right) ----
      const pool = traffic.pool, rl = rivals ? rivals.list : null, nP = pool.length, nAll = nP + (rl ? rl.length : 0);
      for (let i = 0; i < nAll; i++) {
        const v = i < nP ? pool[i] : rl[i - nP];
        if (!v.active) { if (seen.size && seen.has(v)) seen.delete(v); continue; }
        const dx = px - v.x, dz = pz - v.z, d2 = dx * dx + dz * dz;
        let s = seen.get(v);
        if (d2 > 196) { if (s) seen.delete(v); continue; }
        if (!s) { s = { f: 0, has: false, cd: 0, pend: 0, gap: 9 }; seen.set(v, s); }
        const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), f = dx * fx + dz * fz, l = dx * fz - dz * fx;
        const dh = Math.abs(Math.sin(ph + v.yaw));
        const gap = Math.abs(l) - v.hw - PL_HW - dh * 0.9;          // side to side (the tuk-tuk is wider when it is across the road)
        const rel = (vx * fx + vz * fz) - v.speed;                   // how fast the tuk-tuk is going by (+ = overtaking)
        if (s.cd > 0) s.cd -= dt;
        if (v.crashT > 0) { s.cd = 3; s.pend = 0; }
        // alongside -> ahead of its nose (overtake), or alongside -> behind its tail (head-on / it overtakes a slow tuk-tuk: no points for that)
        const mid = (v.front - v.back) / 2;
        if (s.has && s.cd <= 0 && s.f < mid && f >= mid && rel > RULES.nearSpeed && gap < RULES.nearGap && gap > -0.25 && sp > 6) {
          s.cd = 5; s.pend = 0.45; s.gap = gap; // paid a moment later: only if they did not touch after all
        }
        // stage 6, two-way roads only: squeezing past something coming the other way (ahead of its nose -> behind its tail, closing fast)
        if (twoWay && s.has && s.cd <= 0 && s.f > mid && f <= mid && rel < -9 && gap < RULES.nearGap && gap > -0.25 && sp > 6) {
          s.cd = 5; s.pend = 0.45; s.gap = gap; s.headOn = true;
        }
        if (s.pend > 0 && (s.pend -= dt) <= 0) {
          if (s.headOn) { // (stage 6)
            s.headOn = false;
            api.add('near', RULES.near * RULES.headOn, ev, { close: s.gap < 0.45, headOn: true, vehicle: v.kind });
          } else {
            const cut = v.plT > 0 && v.plT < 1.2 && f > 0 && Math.abs(l) < v.hw + 0.9; // it now has the tuk-tuk right in front of it
            api.add('near', RULES.near * (s.gap < 0.45 ? 1.5 : 1) + (cut ? RULES.cutUp : 0), ev, { close: s.gap < 0.45, cut, vehicle: v.kind });
            if (cut) api.counts.cutUp++;
          }
        }
        s.f = f; s.has = true;
      }
      // ---- two wheels ----
      const t2 = ctrl.twoWheel;
      if (t2.active && !ctrl.rolled && !ctrl.recovering) { twOn = true; tw = t2.time; }
      else if (twOn) { twOn = false; if (tw >= RULES.twoWheelMin && !ctrl.rolled && !ctrl.recovering) api.add('twoWheel', RULES.twoWheel * tw, ev, { secs: tw }); tw = 0; }
      // ---- drift ----
      if (ctrl.drifting && sp > RULES.driftSpeed && Math.abs(ctrl.slip) > 0.12) { drOn = true; dr += dt; }
      else if (drOn && !(ctrl.drifting && sp > RULES.driftSpeed)) { drOn = false; if (dr >= RULES.driftMin) api.add('drift', RULES.drift * dr, ev, { secs: dr }); dr = 0; }
      api.building = twOn && tw >= RULES.twoWheelMin ? { kind: 'twoWheel', secs: tw } : drOn && dr >= RULES.driftMin ? { kind: 'drift', secs: dr } : null;
      // ---- red lights + clean sections: need to know how far along the route it is ----
      if (ms !== null && prevMs !== null && ms > prevMs && ms - prevMs < 30) {
        if (loc.path === main) for (const X of traffic.crossings) {
          const line = X.wall ? X.wall.s : X.zs;
          if (X.red && prevMs < line && ms >= line && sp > 4) api.add('red', RULES.red, ev, {});
        }
        if (mode !== 'race' && ms - cleanFrom >= 150) { if (cleanOk) api.add('clean', RULES.cleanFree, ev, {}); cleanFrom = ms; cleanOk = true; }
      }
      if (ms !== null) { if (prevMs === null || Math.abs(ms - prevMs) > 30) cleanFrom = ms; prevMs = ms; }
    },
    /** race: a checkpoint was passed */
    checkpoint(ev, last = false) { if (cleanOk && !last) api.add('clean', RULES.clean, ev, {}); cleanOk = true; },
    finish(time, pos = 0) {
      const timeBonus = Math.max(0, Math.round((PAR - time) * RULES.timeBonus / 10) * 10);
      const posBonus = pos > 0 ? RULES.position[pos - 1] || 0 : 0;
      return { points: api.points, timeBonus, posBonus, total: api.points + timeBonus + posBonus };
    },
  };
  return api;
}
