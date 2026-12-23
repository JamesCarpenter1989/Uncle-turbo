// rivals.js — STAGE 5: the five rival tuk-tuks. Their models, their drivers' heads (the AI), the race standings.
//
//   const rivals = createRivals(scene, tex, M, track, traffic, yaba, settings);
//   rivals.list                      the five ({ def, x, z, yaw, speed, ms, st, pills, finished, tag ... })
//   rivals.bodies                    what physics.js follows with kinematic boxes ({ x, z, y, yaw, box }), like the traffic
//   rivals.reset(mode)               'race': onto the grid round the player (shuffled); 'free': put away
//   rivals.step(h, ctrl, pl, game)   one fixed 60 Hz step (physics.js -> main.js onStep, right after the traffic's own step)
//   rivals.update(dt, alpha, camera) once per drawn frame: the blended poses, wheels, flames, name-tag positions
//   rivals.standings(plMs, plTime)   -> the player's position 1..6 ; rivals.results(plTime) -> the finishing order
//   rivals.events                    this frame's { type: 'ram' | 'boost' | 'crash' | 'say' | 'finish' ... } for main.js
//   rivals.ms                        what all of this costs per drawn frame (ms)
//
// How they drive: KINEMATIC, in road coordinates (which road, metres along it, metres across it), with a physical response
// faked where it shows. That is what the traffic already is, it costs next to nothing, and it cannot get wedged in a wall:
// five more ray-cast vehicles steered by a robot through this traffic would cost ~0.5 ms and spend half the race on their roofs.
//   * every step: what is ahead in my band (traffic, parked cars, people on the road, the player, the others) -> a safe speed;
//     the bends ahead -> a cornering speed; the pill, the rubber band and the difficulty -> a wanted speed.
//   * ~8 times a second: which line across the road is best (longest clear run, the inside of the bend, a pill, a little
//     stubbornness) and is there room beside me to move there. The personalities (roster.js) are the weights.
//   * Soi Texas: decided before the fork; a curve is flown from the main road into the lane and out again at the far end.
//   * contact: with the player (they give way sideways, get shoved forwards, some shove back; hard hits spin them round),
//     with the traffic and parked cars (a crash: spin, maybe onto its side, a hop back onto the wheels), with each other.
//   * the traffic sees each of them exactly as it sees the player (an item on the main road, traffic.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTukTuk } from './tuktuk.js';
import { wheelGeo } from './parts.js';
import { wrapPi } from './track.js';
import { RIVALS, DIFFICULTY } from './roster.js';

const HW = 0.72, HL = 1.63;                       // half width / half length (the player's too)
const PZ = -1.12, AXLE_F = -1.42, AXLE_R = 0.92, R_F = 0.235, R_R = 0.255, HALF_TRACK = 0.63; // tuktuk.js
const VIEW = 262;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);

/** Everything to tune that is not a personality (window.__UT.RIVAL, live). */
export const RIVAL = {
  latAcc: 7.5,        // m/s² of cornering they allow themselves
  soiPace: 0.86,      // x their pace down Soi Texas
  soiEntry: 9.5,      // m/s into the fork
  emptyRoad: 0.9,     // x pace where the traffic is not simulated (far ahead of / behind the player): no free ride out there
  boostTime: 3.2, boostAccel: 9, comedown: 2.0,
  startPills: 1, maxPills: 1, maxBoosts: 3, // (a rival takes a COPY of a pill it drives through: the player's stay on the road)
  crashSpeed: 3.5,    // m/s of closing speed that turns a touch into a crash
  recoverTime: 0.7, recoverHop: 0.9,
  stuckHop: 6,        // s at a standstill before it hops over whatever has boxed it in (never more than ~7 s stuck)
  ramCd: 2.5,
};

export function createRivals(scene, tex, M, track, traffic, yaba, settings) {
  const { main } = track, V = tex.veh.rects, RV = track.desc.rivals, GRID = track.desc.race.grid, GRID_POS = track.desc.race.gridPos ?? 4;
  const CAND_MAIN = RV.cands, CAND_SOI = RV.candsSoi || [-1.5, 0, 1.5], KERB = RV.kerb ?? 1e9, LINE_K = RV.lineK ?? 3.5, LINE_K_SOI = RV.lineKSoi ?? 1.2;
  const LAT_MIN = RV.latMin ?? -(main.halfRoad - 0.85), LAT_MAX = RV.latMax ?? main.halfRoad - 0.85, FIN_LATS = RV.finishLats, LANE_W = RV.laneW ?? 1.75;
  const LAP = track.lapLen, LOOP = !!main.closed, NBK = Math.ceil(main.len / 20);
  // (stage 6b: round a closed road, metres are compared the short way round)
  const rel = LOOP ? (d) => { d %= LAP; return d > LAP / 2 ? d - LAP : d < -LAP / 2 ? d + LAP : d; } : (d) => d;
  // the shortcuts (Soi Texas ...): which one a road is, and which one comes next along the main road
  const SC = track.shortcuts, scOf = new Map(SC.map((q) => [q.path, q]));
  const nextSC = (s) => { for (const q of SC) if (s < q.sIn + 4) return q; return null; };
  const group = new THREE.Group(); group.name = 'rivals'; scene.add(group);
  const events = [];

  // ---- the models: tuktuk.js's builder with each livery; steering merged into the shell, wheels instanced -> 3 draws each ----
  const list = RIVALS.map((def, i) => {
    const g = buildTukTuk(M, tex, {
      body: def.body, roof: def.roof, seat: def.seat, led: def.led, under: def.under, trim: def.trim,
      banner: 'ban_' + def.id, lettering: 'let_' + def.id, stripes: 'art_' + def.id, plate: i % 2 ? 'plateTaxi' : 'plateWhite', driver: def.driver,
    });
    const ud = g.userData, body = ud.body, steer = ud.steer;
    steer.remove(ud.wheels.front); g.remove(ud.wheels.rearL, ud.wheels.rearR);
    ud.wheels.front.geometry.dispose(); ud.wheels.rearL.geometry.dispose();
    const shell = body.children.find((o) => o.name === 'shell'), st = steer.children.find((o) => o.name === 'steering');
    st.geometry.translate(0, 0, PZ);
    const merged = mergeGeometries([shell.geometry, st.geometry], false);
    shell.geometry.dispose(); st.geometry.dispose(); shell.geometry = merged; body.remove(steer);
    { const gg = mergeGeometries([ud.glow.geometry, ud.halo.geometry], false); // lamp halos ride with the road glow: one draw less each
      if (gg) { ud.glow.geometry.dispose(); ud.halo.geometry.dispose(); ud.glow.geometry = gg; body.remove(ud.halo); } }
    g.traverse((o) => { if (o.isMesh && !/^(shell|glow)/.test(o.name)) o.layers.set(1); }); // glass + halos stay out of the road reflection
    g.name = 'rival-' + def.id; g.visible = false; group.add(g);
    return {
      i, def, p: def.p, g, body, kind: 'rival', key: 'rival',
      // traffic-style fields (score.js, hud.js and physics.js read these exactly as they read a traffic vehicle)
      active: false, x: 0, z: 0, y: -40, yaw: 0, speed: 0, hw: HW, front: 1.65, back: 1.6, crashT: 0, plT: 0,
      col: { x: 0, z: 0, y: -40, yaw: 0, box: { min: [-0.72, 0, -1.65], max: [0.72, 2.05, 1.6] } },
      item: { s: 0, lat: 0, bl: 0, bw: HW, hw: HW, back: HL, front: HL, speed: 0, player: true, rival: true, on: false, ref: null },
      // the driver
      st: 'off', path: main, s: 0, lat: 0, latT: 0, latV: 0, v: 0, h: 0, vx: 0, vz: 0, ms: 0, odo: 0,
      spin: 0, spinV: 0, roll: 0, rollT: 0, hop: 0, lift: 0, liftT: 0, liftSide: 1, steerVis: 0,
      px: 0, pz: 0, ph: 0, pspin: 0, proll: 0, phop: 0, plift: 0,
      think: 0, blind: 0, grace: 0, stuck: 0, timer: 0, react: 0, form: 1, takeSoi: false, usedSoi: false, man: null, rec: null,
      pills: 0, boostT: 0, downT: 0, took: new Set(), boosts: 0, crashes: 0, hops: 0, maxStuck: 0,
      finished: null, finIdx: -1, grid: 0, ahead: false, touch: 0, ramCd: 0, sayCd: 0, lean: 0,
      tag: { x: 0, y: 0, k: 1, d: 0, show: false }, say: null, sayT: 0,
    };
  });
  for (const r of list) r.item.ref = r;
  // wheels: 5 fronts + 10 rears, two instanced meshes (the same wheel as the player's, a warm-white LED ring)
  const wF = new THREE.InstancedMesh(wheelGeo(V, R_F, 0.13, { neon: 0xfff0d0 }), M.veh, 5), wR = new THREE.InstancedMesh(wheelGeo(V, R_R, 0.17, { neon: 0xfff0d0 }), M.veh, 10);
  for (const [m, n] of [[wF, 'rivalWheelsF'], [wR, 'rivalWheelsR']]) { m.name = n; m.frustumCulled = false; m.layers.set(1); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; group.add(m); }
  // the boost: a cyan flame from the tail pipe (the player's, yaba.js), one instanced mesh for all five
  const flameGeo = new THREE.ConeGeometry(0.085, 1, 12, 4, true);
  flameGeo.rotateX(Math.PI / 2); flameGeo.translate(0, 0, 0.5);
  { const p = flameGeo.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = 1 - p.getZ(i), w = k * k; c[i * 3] = 0.25 * w + 1.6 * w * w * w; c[i * 3 + 1] = 1.9 * w; c[i * 3 + 2] = 2.6 * k; }
    flameGeo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  const flames = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 5);
  flames.name = 'rivalFlames'; flames.frustumCulled = false; flames.layers.set(1); flames.renderOrder = 5; flames.instanceMatrix.setUsage(THREE.DynamicDrawUsage); flames.count = 0; flames.visible = false; group.add(flames);

  // ---- helpers -------------------------------------------------------------------------------------------
  const _o = {}, _o2 = {};
  const msOf = (r) => { if (r.path === main) return r.s; const q = scOf.get(r.path); return q.sIn + (r.s / q.path.len) * (q.sOut - q.sIn); };
  const place = (r) => { // road coordinates -> the world
    const o = r.path.at(r.s, _o), c = Math.cos(o.h), sn = Math.sin(o.h);
    r.x = o.x + c * r.lat; r.z = o.z + sn * r.lat;
    return o.h;
  };
  /** Nearest point of `path` to (x, z), looking between samples i0 and i1. */
  const project = (path, x, z, i0, i1, out) => {
    let best = 1e18, bi = i0;
    for (let i = Math.max(0, i0); i <= Math.min(path.n, i1); i += 2) { const d = (path.px[i] - x) ** 2 + (path.pz[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
    return path.project(x, z, bi, out);
  };

  // ---- what is around a rival, in its own road coordinates (d = metres ahead of it, lat = metres across the road) ----
  // kind: 0 mover, 1 fixed (parked, a stall, a vehicle crossing), 2 someone on foot, 3 the player, 4 another rival, 5 soft (soi furniture)
  const items = [], spare = [];
  let nItems = 0;
  const push = (d, lat, hw, back, front, sp, kind, ref, al, ahw) => {
    const it = items[nItems] || (items[nItems] = {});
    it.d = d; it.lat = lat; it.hw = hw; it.back = back; it.front = front; it.sp = sp; it.kind = kind; it.ref = ref; it.al = al ?? lat; it.ahw = ahw ?? hw;
    nItems++;
  };
  void spare;
  let plRef = null, plV = 0;
  let stamp = 0;
  const gather = (r) => {
    nItems = 0; stamp++;
    const s = r.s, path = r.path;
    if (path === main) {
      const dyn = traffic.dyn;
      for (let i = 0; i < dyn.length; i++) {
        const it = dyn[i];
        if (it === r.item || it.wall) continue;
        const d = rel(it.s - s); if (d < -14 || d > 100) continue;
        if (it.rival) { const o = it.ref; push(d, it.bl, it.bw, it.back, it.front, it.speed, 4, o, o.lat, HW); }
        else if (it.player) push(d, it.bl, it.bw, it.back, it.front, it.speed, 3, null);
        else if (it.cross) push(d, it.lat, it.hw, it.back, it.front, 0, 1, null);
        else push(d, it.bl, it.bw, it.back, it.front, it.speed, 0, it, it.lat, it.hw);
      }
    } else {
      const pool = traffic.pool;
      for (let i = 0; i < pool.length; i++) { const v = pool[i]; if (!v.active || v.path !== path) continue; const d = v.s - s; if (d < -14 || d > 100) continue; push(d, v.lat, v.hw, v.back, v.front, v.speed * v.dir, 0, v); }
      for (const o of list) if (o !== r && o.active && o.path === path && o.st !== 'recover' && o.st !== 'man') { const d = o.s - s; if (d > -14 && d < 100) push(d, (o.lat + o.latT) / 2, HW + Math.abs(o.latT - o.lat) / 2, HL, HL, o.v, 4, o, o.lat, HW); }
      if (plRef && plRef.active && plRef.path === path) { const d = plRef.s - s; if (d > -14 && d < 100) push(d, plRef.lat, HW + 0.02, HL, HL, plV, 3, null); }
    }
    const arr = traffic.statics.get(path);
    const wrapB = LOOP && path === main;
    if (arr) for (let b = wrapB ? Math.floor((s - 6) / 20) : Math.max(0, Math.floor((s - 6) / 20)), b1 = Math.floor((s + 96) / 20); b <= b1; b++) {
      const B = arr[wrapB ? ((b % NBK) + NBK) % NBK : b]; if (!B) continue;
      for (let i = 0; i < B.length; i++) { const it = B[i], d = wrapB ? rel(it.s - s) : it.s - s; if (d < -8 || d > 100 || (it.closure && it.seen === stamp)) continue; if (it.closure) it.seen = stamp; push(d, it.lat, it.hw, it.back, it.front, 0, path !== main ? 5 : it.closure ? 6 : 1, null); }
    }
    // people on the carriageway (zebras when Yaowarat is red, walkers across the soi)
    const peds = traffic.peds, ah = path.at(s, _o2).h, fx = Math.sin(ah), fz = -Math.cos(ah);
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      if (!p.active || p.wait > 0 || p.d < p.r0 - 0.7 || p.d > p.r1 + 0.3) continue;
      const dx = p.x - r.x, dz = p.z - r.z;
      if (dx * dx + dz * dz > 2500) continue;
      const f = dx * fx + dz * fz, l = dx * -fz + dz * fx;
      if (f < -2 || Math.abs(l) > 12) continue;
      push(f, r.lat + l + (p.dx * -fz + p.dz * fx) * 0.7, 0.55, 0.45, 0.45, 0, 2, null); // (a little ahead of where the walker is going)
    }
  };
  let gSp = 0, gKind = -1;
  /** Clear road ahead in the band lat +- hw (metres to the nearest thing's tail). Sets gSp / gKind. */
  const gapIn = (lat, hw, mg, noMovers) => {
    let g = 1e9; gSp = 0; gKind = -1;
    for (let i = 0; i < nItems; i++) {
      const it = items[i];
      if (it.d <= 0 || it.kind === 5 || (noMovers && (it.kind === 0 || it.kind === 3 || it.kind === 4))) continue;
      const dl = it.lat - lat, w = it.hw + hw + mg;
      if (dl >= w || -dl >= w) continue;
      const gg = it.d - it.back - 1.65;
      if (gg < g) { g = gg; gSp = it.sp; gKind = it.kind; }
    }
    return g;
  };
  /** Is something beside the rival, between where it is and the line `L` it wants? */
  const sideBusy = (r, L, bully) => {
    const lo = Math.min(r.lat, L) - HW - 0.12, hi = Math.max(r.lat, L) + HW + 0.12;
    for (let i = 0; i < nItems; i++) {
      const it = items[i];
      if (it.kind === 5 || it.kind === 2) continue;
      if (bully && (it.kind === 3 || it.kind === 4)) continue;      // the rammer does not mind who is there
      if (it.lat + it.hw <= lo || it.lat - it.hw >= hi) continue;
      const dl = it.lat - r.lat; if (Math.abs(dl) < it.hw + HW - 0.05) continue; // in my own lane: ahead or behind, not beside
      const closing = Math.max(0, it.sp - r.v);
      if (it.d < it.front + 1.65 + 0.5 && it.d > -(it.back + 1.65 + 0.4 + closing * 0.55)) return true;
    }
    return false;
  };
  /** Is the spot (ds ahead, lat) free of everything? (where a hop may land) */
  const spotFree = (ds, L) => {
    for (let i = 0; i < nItems; i++) {
      const it = items[i]; if (it.kind === 5) continue;
      if (Math.abs(it.d - ds) < it.back + 1.65 + 1.2 + Math.max(0, it.sp) * 0.4 && Math.abs(it.lat - L) < it.hw + HW + 0.25) return false;
    }
    return true;
  };

  // ---- the states -----------------------------------------------------------------------------------------
  const D = () => DIFFICULTY[settings.difficulty] || DIFFICULTY.normal;
  const crash = (r, big, side = 0) => {
    if (r.st === 'crash' || r.st === 'recover') return;
    r.st = 'crash'; r.man = null; r.timer = rnd(1.2, 1.9); r.crashT = r.timer + RIVAL.recoverTime; r.crashes++;
    r.spinV = (side || (Math.random() < 0.5 ? -1 : 1)) * rnd(4, 8) * clamp(r.v / 12, 0.4, 1.3);
    r.rollT = big ? (r.spinV > 0 ? 1 : -1) : 0;
    r.boostT = 0; r.downT = 0; r.liftT = 0; r.blind = 0; r.latT = r.lat;
    events.push({ type: 'crash', rival: r, big });
  };
  const startRecover = (r, ds = 0) => {
    gather(r);
    const cands = r.path === main ? CAND_MAIN : CAND_SOI;
    let best = r.lat, bs = -1e9;
    const room = r.path === main && main.hr ? Math.min(main.halfAt(r.s), main.halfAt(r.s + ds)) - 0.9 : 1e9;
    for (const L of cands) {
      if (!spotFree(ds, L) || Math.abs(L) > room) continue;
      const sc = Math.min(40, gapIn(L, HW, 0.2)) - Math.abs(L - r.lat) * 3 - (Math.abs(L) > KERB ? 8 : 0);
      if (sc > bs) { bs = sc; best = L; }
    }
    const spin1 = Math.round(r.spin / (Math.PI * 2)) * Math.PI * 2;
    r.rec = { t: 0, lat0: r.lat, lat1: best, s0: r.s, s1: LOOP && r.path === main ? r.s + ds : Math.min(r.path.len - 8, r.s + ds), spin0: r.spin, spin1, roll0: r.roll };
    r.st = 'recover'; r.v = 0; r.latV = 0; r.spinV = 0; r.rollT = 0; r.stuck = 0;
  };
  /** A curve flown from where the rival is to (x1, z1, heading h1): the fork into Soi Texas and back out. */
  const fly = (r, x1, z1, h1, then) => {
    const x0 = r.x, z0 = r.z, h0 = r.h, d = Math.hypot(x1 - x0, z1 - z0), k = d * 0.38;
    const m = { x0, z0, x1: x0 + Math.sin(h0) * k, z1: z0 - Math.cos(h0) * k, x2: x1 - Math.sin(h1) * k, z2: z1 + Math.cos(h1) * k, x3: x1, z3: z1, u: 0, len: d * 1.06, then, ms0: r.ms, ms1: then.ms };
    r.man = m; r.st = 'man'; r.latV = 0;
  };

  const FIN_MS = track.sStart + track.raceLen, LINE_MID = RV.lineMid ?? 0; // where the race ends, in main-road metres (lap races: every lap counted)
  let clock = 0, running = false, mode = 'race', finCount = 0, plMsLast = track.sStart, plDone = false, stepN = 0, sayCd = 0, costAcc = 0;
  const api = {
    RIVAL, list, events, group, wheels: [wF, wR], flames, bodies: list.map((r) => r.col), ms: 0, msMax: 0, touchT: 0,
    get clock() { return clock; },
    /** Leaving this track: the five out of the scene, their buffers freed. */
    dispose() {
      scene.remove(group);
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
      flames.material.dispose();
    },

    reset(m = 'race') {
      mode = m; clock = 0; running = false; finCount = 0; plMsLast = track.sStart; plDone = false; sayCd = 3; events.length = 0; api.touchT = 0;
      const order = [0, 1, 2, 3, 4];
      for (let i = 4; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
      const d = D();
      list.forEach((r, i) => {
        const slot = GRID[order[i]];
        r.active = m === 'race'; r.st = r.active ? 'grid' : 'off'; r.path = main; r.grid = order[i] < GRID_POS - 1 ? order[i] + 1 : order[i] + 2; // (the player is 4th)
        r.lap = main.closed && slot[0] < 0 ? -1 : 0; r.relP = main.closed ? ((slot[0] % LAP) + LAP) % LAP : 0;
        r.s = track.sStart + slot[0]; r.lat = r.latT = slot[1]; r.latV = 0; r.v = 0; r.speed = 0; r.vx = r.vz = 0; r.odo = 0;
        r.spin = r.spinV = r.roll = r.rollT = r.hop = r.lift = r.liftT = 0; r.crashT = 0; r.man = null; r.rec = null;
        r.think = Math.random() * 0.12; r.blind = 0; r.grace = 2; r.stuck = 0; r.maxStuck = 0; r.react = Math.random() * d.start; r.form = rnd(0.975, 1.03);
        r.takeSoi = SC.length > 0 && Math.random() < r.p.soi; r.usedSoi = false; r.sc = SC[0] || null;
        r.pills = RIVAL.startPills; r.boostT = r.downT = 0; r.took.clear(); r.boosts = 0; r.crashes = 0; r.hops = 0;
        r.finished = null; r.finIdx = -1; r.ahead = r.s > track.sStart; r.touch = 0; r.ramCd = 0; r.say = null; r.sayT = 0; r.lean = 0; r.steerVis = 0;
        r.h = place(r); r.ms = r.s; r.y = r.active ? 0 : -40;
        r.px = r.x; r.pz = r.z; r.ph = r.h; r.pspin = r.proll = r.phop = r.plift = 0;
        r.yaw = -r.h; r.item.on = false;
        const c = r.col; c.x = r.x; c.z = r.z; c.y = r.y; c.yaw = r.yaw;
        r.g.visible = false; r.tag.show = false;
      });
    },

    /** One fixed step. pl = main.js's view of the player on the route; game = the race state. */
    step(h, ctrl, pl, game) {
      if (mode !== 'race') return;
      const t0 = performance.now();
      plRef = pl; stepN++;
      const racing = game.state === 'racing', over = game.state === 'finished';
      if (racing || over) { running = true; clock += h; } else running = false;
      if (pl && pl.ms !== null && pl.ms !== undefined && (!LOOP || (pl.raceS !== null && pl.raceS !== undefined))) plMsLast = LOOP ? pl.raceS : pl.ms; // (lap races: the player's metres with every lap counted, as r.ms is)
      plDone = over;
      const px = ctrl.cur.x, pz = ctrl.cur.z, ph = ctrl.heading, pvx = ctrl.vx, pvz = ctrl.vz;
      plV = Math.hypot(pvx, pvz);
      const d = D(), focus = traffic.focus;
      if (api.touchT > 0) api.touchT -= h;
      if (sayCd > 0) sayCd -= h;

      for (let n = 0; n < list.length; n++) {
        const r = list[n];
        if (!r.active) continue;
        if (r.st === 'gone') { r.x = r.z = r.px = r.pz = 1e6; r.col.y = -40; r.item.on = false; r.speed = r.v = 0; continue; } // (home, and off the circuit)
        r.px = r.x; r.pz = r.z; r.ph = r.h; r.pspin = r.spin; r.proll = r.roll; r.phop = r.hop; r.plift = r.lift;
        const p = r.p;
        if (r.crashT > 0) r.crashT -= h;
        if (r.touch > 0) r.touch -= h;
        if (r.ramCd > 0) r.ramCd -= h;
        if (r.sayT > 0 && (r.sayT -= h) <= 0) r.say = null;

        if (r.st === 'grid') {
          if (running && clock >= r.react) { r.st = 'drive'; r.grace = 2.5; }
        } else if (r.st === 'drive') {
          gather(r);
          const path = r.path, onMain = path === main, s = r.s, sJ1 = r.sc ? r.sc.sIn : -1e9;
          const c0 = path.curv(s);
          // ---- which line (8 times a second) ----
          if ((r.think -= h) <= 0) {
            r.think = 0.1 + Math.random() * 0.05;
            const cands = onMain ? CAND_MAIN : CAND_SOI, cAhead = path.curv(s + 22 + r.v);
            // (stage 6b: where the road narrows, only the lines that fit: here and a little way on)
            const room = onMain && main.hr ? Math.min(main.halfAt(s), main.halfAt(s + 10 + r.v), main.halfAt(s + 26 + r.v * 1.5)) - 0.9 : 1e9;
            const lineLat = onMain ? clamp(LINE_MID + clamp(cAhead * 260, -1, 1) * LINE_K, Math.max(LAT_MIN, -room), Math.min(LAT_MAX, room)) : clamp(cAhead * 260, -1, 1) * LINE_K_SOI;
            const forSoi = onMain && r.takeSoi && r.finished === null && s > sJ1 - 95 && s < sJ1;
            const escape = r.stuck > 2.2;
            let pill = null;
            if (r.pills < RIVAL.maxPills && r.boosts + r.pills < RIVAL.maxBoosts && r.finished === null) for (const q of yaba.pills) if (q.on && q.path === path && !r.took.has(q.i) && Math.abs(q.lat) < room && (onMain ? rel(q.s - s) : q.s - s) > 6 && (onMain ? rel(q.s - s) : q.s - s) < 55) { pill = q; break; }
            let best = r.latT, bs = -1e9, bg = 0;
            for (let k = 0; k < cands.length; k++) {
              const L = cands[k];
              if (L > room || L < -room) continue;
              const g = gapIn(L, HW, 0.12), gc = Math.min(g, 90);
              let sc = gc + (g < 70 ? clamp(gSp, 0, 14) * 1.6 : 0);
              if (!escape) {
                sc -= Math.abs(L - r.lat) * 2.2 + Math.abs(L - lineLat) * p.line * 2.6;
                if (onMain && Math.abs(L) > KERB) sc -= 9;       // the kerb lanes: things pull out, things are parked
                if (Math.abs(L - r.latT) < 0.2) sc += p.lc;      // stubbornness
                if (forSoi) sc -= Math.abs(L - RV.soiLat) * 7;    // the soi leaves from the right-hand side
                if (pill && Math.abs(pill.lat - L) < 1.0 && gc > rel(pill.s - s)) sc += 16;
                if (r.finished !== null) sc -= Math.abs(L - FIN_LATS[r.finIdx % 5]) * 5; // past the flag: spread out
              }
              if (sc > bs && (Math.abs(L - r.lat) < 0.3 || !sideBusy(r, L, p.ram > 0.6 && Math.random() < 0.5))) { bs = sc; best = L; bg = g; }
            }
            void bg;
            // the rammer: someone alongside? lean on them
            if (p.ram > 0.5 && r.grace <= 0 && r.finished === null) for (let i = 0; i < nItems; i++) {
              const it = items[i];
              if ((it.kind === 3 || it.kind === 4) && Math.abs(it.d) < 2.6 && Math.abs(it.lat - r.lat) < 3.6 && Math.abs(it.lat - r.lat) > 1.3 && Math.random() < 0.25 * p.ram) { best = clamp(it.lat, CAND_MAIN[0], CAND_MAIN[CAND_MAIN.length - 1]); r.blind = 0; break; }
            }
            r.latT = room < 1e8 ? clamp(best, -room, room) : best;
            // mistakes: brakes late now and then (more of them for the Farang, fewer on Hard)
            if (r.grace <= 0 && r.finished === null && Math.random() < p.err * d.errors / 60 * 0.125) {
              if (Math.random() < 0.6) r.blind = rnd(0.45, 0.9);
              else if (p.wild && r.v > 11) { crash(r, Math.random() < 0.4); }
              else r.latT = clamp(r.latT + (Math.random() < 0.5 ? -LANE_W : LANE_W), Math.max(cands[0], -room), Math.min(cands[cands.length - 1], room));
            }
            // show-off / overcooked it: up on two wheels for a moment
            if (r.liftT <= 0 && r.v > 10.5 && r.finished === null && (Math.random() < p.show / 60 * 0.125 || (Math.abs(r.latV) > 3.0 && Math.random() < 0.12))) {
              r.liftT = rnd(0.7, 1.7); r.liftSide = Math.abs(r.latV) > 0.8 ? (r.latV > 0 ? 1 : -1) : Math.random() < 0.5 ? -1 : 1;
            }
            // a pill: with a clear, straight road ahead (the Farang does not wait for one); keener when chasing the player
            if (r.pills > 0 && r.boostT <= 0 && r.grace <= 0 && r.finished === null && r.v > 7 && clock > 5) {
              const clear = gapIn((r.lat + r.latT) / 2, HW + Math.abs(r.latT - r.lat) / 2, 0.3), straight = Math.abs(path.curv(s + 30)) < 0.006 && Math.abs(path.curv(s + 60)) < 0.008;
              const behind = plMsLast - r.ms, keen = behind > 8 && behind < 90 ? 2.2 : 1, last = FIN_MS - r.ms < 130 ? 3 : 1;
              const soiNear = onMain && r.takeSoi && s > sJ1 - 130 && s < sJ1 + 5;
              if (!soiNear && (p.wild ? clear > 22 : clear > 62 && straight && onMain) && Math.random() < p.pill * keen * last * 0.125) {
                r.pills--; r.boostT = RIVAL.boostTime; r.boosts++; events.push({ type: 'boost', rival: r });
              }
            }
          }
          // ---- how fast ----
          const gapMs = r.ms - plMsLast, bk = clamp((Math.abs(gapMs) - d.band[0]) / (d.band[1] - d.band[0]), 0, 1);
          const rubber = plDone || !running ? 1 : gapMs > 0 ? 1 - d.ease * bk : 1 + d.help * bk;
          const dF = LOOP ? rel(r.ms - focus) : 0, empty = (LOOP ? dF > 225 || dF < -58 : r.ms > focus + 225 || r.ms < focus - 58) ? RIVAL.emptyRoad : 1;
          let want = p.top * d.pace * rubber * r.form * empty * (onMain ? 1 : RIVAL.soiPace);
          let acc = p.accel, aLat = RIVAL.latAcc;
          if (r.boostT > 0) { r.boostT -= h; want = Math.max(want, d.boost * (onMain ? 1 : 0.75)); acc += RIVAL.boostAccel; aLat *= 1.25; if (r.boostT <= 0) r.downT = RIVAL.comedown; }
          else if (r.downT > 0) { r.downT -= h; want *= 0.88; }
          if (r.finished !== null && LOOP) {
            // STAGE 6b: a lap track has no road beyond the flag to park on (the others are still racing round it): it eases off,
            // carries on with the traffic, and is put away once the haze (or the camera's back) has it
            want = Math.min(want, 8.5);
            const dx = r.x - px, dz = r.z - pz, ahead = dx * Math.sin(ph) - dz * Math.cos(ph);
            if (clock - r.finished > 2.5 && (dx * dx + dz * dz > (VIEW - 12) * (VIEW - 12) || (ahead < -30 && !plDone))) { r.st = 'gone'; r.v = 0; r.latV = 0; }
          } else if (r.finished !== null) { const stopS = Math.min(main.len - 42, track.sFinish + 20 + r.finIdx * 6); want = Math.min(9, Math.sqrt(2 * 4 * Math.max(0, stopS - s))); }
          let vT = want;
          // the bends ahead
          for (let k = 0; k < 5; k++) {
            const dd = k * 9, c = Math.abs(path.curv(s + dd + 2));
            if (c > 0.004) { const vc = Math.sqrt(aLat / c), vv = Math.sqrt(vc * vc + 2 * p.brake * 0.7 * dd); if (vv < vT) vT = vv; }
          }
          if (onMain && r.takeSoi && r.finished === null && s < sJ1 - 9) { const dd = sJ1 - 9 - s; if (dd < 90) vT = Math.min(vT, Math.sqrt(RIVAL.soiEntry ** 2 + 2 * 4.5 * dd)); }
          if (!onMain && s > path.len - 60) vT = Math.min(vT, Math.sqrt(RIVAL.soiEntry ** 2 + 2 * 4.5 * Math.max(0, path.len - 26 - s)));
          // what is in front
          const bl = (r.lat + r.latT) / 2, bw = HW + Math.abs(r.latT - r.lat) / 2;
          if (r.blind > 0) r.blind -= h;
          const g = gapIn(bl, bw, 0.1, r.blind > 0), vb = Math.max(0, gSp);
          if (g < 1e8) {
            const df = Math.max(0, g - 1.3 - p.gap * vb - (gSp < 0 ? -gSp * 0.8 : 0));
            const vs = Math.sqrt(vb * vb + 2 * p.brake * 0.75 * df);
            if (vs < vT) vT = vs;
            if (g < 0.3) vT = Math.min(vT, vb * 0.9);
          }
          const a = vT < r.v ? Math.max((vT - r.v) * 3.2, -Math.max(p.brake, 9)) : Math.min((vT - r.v) * 1.5, acc); // (pulls away like the player's engine: it chases the speed)
          r.v = Math.max(0, r.v + a * h);
          // ---- across the road ----
          let latT = r.latT;
          if (r.downT > 0) latT += Math.sin(clock * 7 + r.i) * 0.35;                      // the comedown: a wobble
          const lvMax = Math.min(p.latV, 0.3 * r.v + (r.stuck > 2.2 ? 1.1 : 0.15));
          const lvT = clamp((latT - r.lat) * 2.4, -lvMax, lvMax), dv = clamp(lvT - r.latV, -11 * h, 11 * h);
          r.latV += dv; r.lat += r.latV * h;
          const half = path.halfRoad - 0.85 + (onMain ? 0 : Math.max(0, 30 - Math.min(s, path.len - s)) * 0.12), hw2 = onMain && main.hr ? main.halfAt(s) - 0.85 : 1e9, hi = onMain ? Math.min(LAT_MAX, hw2) : half, lo = onMain ? Math.max(LAT_MIN, -hw2) : -half;
          if (r.lat > hi) { r.lat = hi; if (r.latV > 0) r.latV = 0; } else if (r.lat < lo) { r.lat = lo; if (r.latV < 0) r.latV = 0; }
          r.s += r.v * h / clamp(1 - r.lat * c0, 0.75, 1.3);                               // (the inside of a bend is the shorter way round)
          if (main.closed && onMain && r.s >= main.len) { r.s -= main.len; r.sc = SC[0] || null; r.took.clear(); if (r.sc) r.takeSoi = Math.random() < r.p.soi; } // lap races: round again (and think again about the shortcut)
          r.odo += r.v * h;
          // ---- touching the traffic / a parked car / a stall ----
          for (let i = 0; i < nItems; i++) {
            const it = items[i];
            if (it.kind >= 2) continue;
            const ov = it.ahw + HW - Math.abs(it.al - r.lat);
            if (ov < 0.05 || it.d > it.back + 1.6 || it.d < -(it.front + 1.6)) continue;
            const side = r.lat >= it.al ? 1 : -1, rel = r.v - Math.max(0, it.sp), deep = (it.d > 0 ? it.back + 1.6 - it.d : it.front + 1.6 + it.d);
            if (it.d > 0 && rel > RIVAL.crashSpeed && ov > 0.28 && r.grace <= 0) {
              if (it.ref && it.ref.K && it.ref.crashT <= 0 && !(it.ref.crashCd > 0)) { it.ref.crashT = rnd(1.6, 2.4); it.ref.haz = true; } // its driver stops, hazards on
              crash(r, rel > 9 || Math.random() < 0.3, side);
              break;
            }
            // a scrape: pushed apart sideways (or held up, if there is no sliding past it)
            if (ov < deep || ov < 0.5) { r.lat += side * Math.min(ov, 4 * h); if (r.latV * side < 0) r.latV = side * 0.6; if (rel > 2) r.v -= rel * 0.5 * h * 6; }
            else if (it.d > 0) r.v = Math.min(r.v, Math.max(0, it.sp) * 0.95);
          }
          if (r.st === 'drive') {
            // the pills on the road (the player's stay where they are: a rival only takes a copy)
            if (r.pills < RIVAL.maxPills && r.boosts + r.pills < RIVAL.maxBoosts && r.finished === null) for (const q of yaba.pills) if (q.on && !r.took.has(q.i) && (q.x - r.x) ** 2 + (q.z - r.z) ** 2 < 4.4) { r.took.add(q.i); r.pills++; q.bump = 1; events.push({ type: 'pickup', rival: r }); }
            // stuck? squeeze out sideways, and in the end hop over the lot
            if (r.finished === null && running) {
              if (r.v < 1.1) { r.stuck += h; if (r.stuck > r.maxStuck) r.maxStuck = r.stuck; } else r.stuck = Math.max(0, r.stuck - h * 3);
              if (r.stuck > RIVAL.stuckHop) {
                let ds = 0, ok = false;
                for (const dd of [7, 11, 16, 22, 30]) { for (const L of (onMain ? CAND_MAIN : CAND_SOI)) if (spotFree(dd, L)) { ok = true; break; } if (ok) { ds = dd; break; } }
                r.hops++; startRecover(r, ok ? ds : 0); events.push({ type: 'hop', rival: r });
              }
            }
            // ---- the fork: into Soi Texas, and out of it at the far end ----
            if (onMain && r.takeSoi && r.finished === null && r.s >= sJ1 - 9 && r.s < sJ1 + 4) {
              const soi = r.sc.path;
              r.h = place(r) + Math.atan2(r.latV, Math.max(r.v, 4));
              const w = soi.w(0, 26), o = soi.at(26, _o);
              r.ms = msOf(r);
              fly(r, w[0], w[1], o.h, { path: soi, s: 26, lat: 0, ms: sJ1 + (26 / soi.len) * (r.sc.sOut - sJ1) });
              r.usedSoi = true;
            } else if (!onMain && r.s >= path.len - 26) {
              r.h = place(r) + Math.atan2(r.latV, Math.max(r.v, 4));
              const q = scOf.get(path), sT = q.sOut + 18; let L = RV.soiExitLat;
              const w = main.w(L, sT), o = main.at(sT, _o);
              r.ms = msOf(r);
              fly(r, w[0], w[1], o.h, { path: main, s: sT, lat: L, ms: sT });
              r.sc = nextSC(sT); if (r.sc) r.takeSoi = Math.random() < r.p.soi;
            }
          }
        } else if (r.st === 'man') {
          // flying the curve between the roads: just keep clear of whoever is right in front
          const m = r.man;
          let vT = RIVAL.soiEntry * (r.boostT > 0 ? 1.15 : 1);
          const fx = Math.sin(r.h), fz = -Math.cos(r.h);
          const look = (ox, oz, ov) => { const dx = ox - r.x, dz = oz - r.z, f = dx * fx + dz * fz, l = dx * -fz + dz * fx; if (f > 0 && f < 12 && Math.abs(l) < 1.7) vT = Math.min(vT, Math.max(0, ov * 0.9 + (f - 3.6) * 1.5)); };
          look(px, pz, plV);
          for (const o of list) if (o !== r && o.active) look(o.x, o.z, o.v);
          const pool = traffic.pool;
          for (let i = 0; i < pool.length; i++) { const v = pool[i]; if (v.active && (v.x - r.x) ** 2 + (v.z - r.z) ** 2 < 160) look(v.x, v.z, v.speed * (Math.sin(-v.yaw) * fx - Math.cos(-v.yaw) * fz)); }
          if (r.boostT > 0) r.boostT -= h;
          r.v = Math.max(0, r.v + clamp((vT - r.v) * 3, -9, p.accel) * h);
          if (r.v < 1.1) { r.stuck += h; if (r.stuck > r.maxStuck) r.maxStuck = r.stuck; } else r.stuck = Math.max(0, r.stuck - h * 3);
          m.u = Math.min(1, m.u + (Math.max(r.v, r.stuck > 3 ? 2.5 : 0) * h) / m.len);
          const u = m.u, b0 = (1 - u) ** 3, b1 = 3 * u * (1 - u) ** 2, b2 = 3 * u * u * (1 - u), b3 = u ** 3;
          r.x = b0 * m.x0 + b1 * m.x1 + b2 * m.x2 + b3 * m.x3; r.z = b0 * m.z0 + b1 * m.z1 + b2 * m.z2 + b3 * m.z3;
          const tx = 3 * (1 - u) ** 2 * (m.x1 - m.x0) + 6 * u * (1 - u) * (m.x2 - m.x1) + 3 * u * u * (m.x3 - m.x2), tz = 3 * (1 - u) ** 2 * (m.z1 - m.z0) + 6 * u * (1 - u) * (m.z2 - m.z1) + 3 * u * u * (m.z3 - m.z2);
          r.h = Math.atan2(tx, -tz); r.ms = m.ms0 + (m.ms1 - m.ms0) * u; r.odo += r.v * h;
          if (u >= 1) { const t = m.then; r.path = t.path; r.s = t.s; r.lat = r.latT = t.lat; r.latV = 0; r.man = null; r.st = 'drive'; r.think = 0; r.stuck = 0; }
        } else if (r.st === 'crash') {
          r.v = Math.max(0, r.v - 13 * h); r.s += r.v * h; r.lat += r.latV * h; r.latV *= Math.exp(-h * 3);
          const half = r.path.halfRoad - 0.85, hw2 = r.path === main && main.hr ? main.halfAt(r.s) + 1.15 : 1e9; r.lat = r.path === main ? clamp(r.lat, Math.max(LAT_MIN - 2, -hw2), Math.min(LAT_MAX + 2, hw2)) : clamp(r.lat, -half - 2, half + 2);
          r.spin += r.spinV * h; r.spinV *= Math.exp(-h * 2.0);
          r.roll += (r.rollT * 1.45 - r.roll) * (1 - Math.exp(-h * 7));
          if ((r.timer -= h) <= 0) startRecover(r);
        } else if (r.st === 'recover') {
          const q = r.rec; q.t = Math.min(1, q.t + h / RIVAL.recoverTime);
          const e = q.t * q.t * (3 - 2 * q.t);
          r.lat = q.lat0 + (q.lat1 - q.lat0) * e; r.s = q.s0 + (q.s1 - q.s0) * e;
          r.spin = q.spin0 + (q.spin1 - q.spin0) * Math.min(1, e * 1.25); r.roll = q.roll0 * (1 - Math.min(1, e * 1.25));
          r.hop = Math.sin(Math.PI * q.t) * RIVAL.recoverHop;
          if (q.t >= 1) { r.st = 'drive'; r.spin = 0; r.roll = 0; r.hop = 0; r.rec = null; r.latT = r.lat; r.v = 2.5; r.grace = 1.6; r.think = 0; r.stuck = 0; }
        }
        if (r.grace > 0) r.grace -= h;

        // ---- world pose ----
        if (r.st !== 'man') {
          const rh = place(r);
          const want = rh + Math.atan2(r.latV, Math.max(r.v, 5));
          r.h += wrapPi(want - r.h) * (1 - Math.exp(-h * 12));
          r.ms = msOf(r);
        }
        if (main.closed) { // lap races: every lap counts (a lap starts at the start line, wherever the spline's own seam is)
          const rel = ((r.ms - track.sStart) % LAP + LAP) % LAP;
          if (rel < r.relP - LAP / 2) r.lap++;
          r.relP = rel; r.ms = track.sStart + r.lap * LAP + rel;
        }
        r.vx = Math.sin(r.h) * r.v; r.vz = -Math.cos(r.h) * r.v; r.speed = r.v;
        // two wheels: up, hold, down
        if (r.liftT > 0) { r.liftT -= h; r.lift += (1 - r.lift) * (1 - Math.exp(-h * 6)); } else if (r.lift > 0) { r.lift -= h * 2.6; if (r.lift < 0) r.lift = 0; }

        // ---- the player: bumps, shoves, rams ----
        if (r.st !== 'recover' && !ctrl.recovering) {
          const dx = px - r.x, dz = pz - r.z;
          if (dx * dx + dz * dz < 30) {
            const hh = r.h + r.spin, fx = Math.sin(hh), fz = -Math.cos(hh), f = dx * fx + dz * fz, l = dx * -fz + dz * fx; // f = the player ahead of it, l = to its right
            const dh = Math.abs(Math.sin(ph - hh));
            const tl = HW * 2 + dh * 0.9 + 0.1, tf = HL * 2 - dh * 0.9 + 0.14;
            if (Math.abs(l) < tl && Math.abs(f) < tf) {
              const pl2 = tl - Math.abs(l), pf = tf - Math.abs(f);
              const pAlong = pvx * fx + pvz * fz, pAcross = pvx * -fz + pvz * fx, rAcross = r.latV;
              r.touch = 0.3; api.touchT = 0.35;
              let hit = 0, mine = false; // how hard, and was it the player who did it
              if (pl2 < pf) { // side to side
                const sgn = l >= 0 ? 1 : -1, closing = (rAcross - pAcross) * sgn;
                hit = Math.max(0, closing); mine = -pAcross * sgn > rAcross * sgn + 0.3;
                if (r.st === 'drive') {
                  r.lat -= sgn * Math.min(pl2, 5 * h);                               // it gives way (the player's body is the heavy one here)
                  if (r.latV * sgn > -0.8) r.latV = -sgn * Math.max(0.8, hit * 0.55);
                  if (p.ram < 0.6 || mine) r.latT = r.path === main ? clamp(r.lat - sgn * (mine ? 1.9 : 1.1), LAT_MIN + 0.05, LAT_MAX - 0.05) : clamp(r.lat - sgn * (mine ? 1.9 : 1.1), -(r.path.halfRoad - 0.9), r.path.halfRoad - 0.9);
                  if (mine && hit > 1.0) r.v = Math.max(0, r.v - hit * 0.5);
                  // a hard shove can put it on two wheels, a very hard one spins it
                  if (mine && hit > 2.2 && r.liftT <= 0) { r.liftT = 0.9; r.liftSide = -sgn; }
                  if (mine && (hit > 4.2 || (hit > 2.8 && (r.lift > 0.4 || p.wild))) && r.grace <= 0) crash(r, hit > 5.5, -sgn);
                  // the rammer shoves back: a real push on the player's body
                  if (!mine && hit > 0.8 && p.ram > 0.5 && r.ramCd <= 0) {
                    const k = Math.min(2.4, 0.9 + hit * 0.5) * ctrl.T.mass, rx = -fz * sgn, rz = fx * sgn;
                    ctrl.body.applyImpulse({ x: rx * k, y: 0, z: rz * k }, true); r.ramCd = 1.2;
                    events.push({ type: 'rammed', rival: r });
                  }
                }
              } else if (f > 0) { // its nose on the player's tail: it does not bulldoze
                hit = Math.max(0, r.v - pAlong); mine = false;
                if (r.st === 'drive') { r.v = Math.min(r.v, Math.max(0, pAlong) + 0.4); if (r.think > 0.02) r.think = 0.02; }
              } else { // the player into its tail: shoved forwards
                hit = Math.max(0, pAlong - r.v); mine = true;
                if (r.st === 'drive') { r.v += hit * 0.55; if (hit > 8.5 && r.grace <= 0) crash(r, hit > 13, l >= 0 ? -1 : 1); }
              }
              if (mine && hit > 1.3 && r.ramCd <= 0 && running && !plDone) { r.ramCd = RIVAL.ramCd; events.push({ type: 'ram', rival: r, hard: hit > 4 }); }
            }
          }
        }
        // ---- the finish ----
        if (r.finished === null && r.path === main && r.ms >= FIN_MS && running) {
          r.finished = clock - (r.ms - FIN_MS) / Math.max(r.v, 1); r.finIdx = finCount++; r.boostT = 0; r.liftT = 0; r.finS = r.ms;
          events.push({ type: 'finish', rival: r });
        }
        // ---- what the others read ----
        r.yaw = -(r.h + r.spin);
        const c = r.col; c.x = r.x; c.z = r.z; c.yaw = r.yaw; c.y = r.st === 'recover' || r.st === 'gone' ? -40 : 0; // (no body while it hops: it must not land on the player)
        const it = r.item;
        it.on = r.path === main && r.st !== 'recover' && r.st !== 'man' && r.st !== 'gone';
        if (it.on) { it.s = r.s; it.lat = r.lat; it.bl = (r.lat + r.latT) / 2; it.bw = HW + 0.02 + Math.abs(r.latT - r.lat) / 2; it.speed = r.st === 'crash' ? 0 : r.v; it.hw = HW; }
      }

      // ---- each other: no two in the same place ----
      for (let i = 0; i < list.length; i++) {
        const a = list[i]; if (!a.active || a.st === 'recover' || a.st === 'gone') continue;
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j]; if (!b.active || b.st === 'recover' || b.st === 'gone') continue;
          const dx = b.x - a.x, dz = b.z - a.z; if (dx * dx + dz * dz > 14) continue;
          const fx = Math.sin(a.h), fz = -Math.cos(a.h), f = dx * fx + dz * fz, l = dx * -fz + dz * fx;
          if (Math.abs(l) >= 1.5 || Math.abs(f) >= 3.2) continue;
          const ol = 1.5 - Math.abs(l), of = 3.2 - Math.abs(f);
          if (ol < of || a.st !== 'drive' || b.st !== 'drive') {
            const sg = l >= 0 ? 1 : -1, wa = clamp(0.5 - 0.3 * (a.p.ram - b.p.ram), 0.15, 0.85), push = Math.min(ol, 5 * h);
            if (a.st === 'drive') { a.lat -= sg * push * wa; if (a.latV * sg > -0.5) a.latV = -sg * 0.9; }
            if (b.st === 'drive') { b.lat += sg * push * (1 - wa); if (b.latV * sg < 0.5) b.latV = sg * 0.9; }
            const closing = (a.latV - b.latV) * sg;
            if (closing > 3.2 && a.st === 'drive' && b.st === 'drive') { const w = a.p.err > b.p.err ? a : b; if (w.grace <= 0 && Math.random() < 0.02 * w.p.err) crash(w, false, w === a ? -sg : sg); }
          } else if (f > 0) { if (a.v > b.v) a.v = Math.max(b.v * 0.97, a.v - 20 * h); }
          else if (b.v > a.v) b.v = Math.max(a.v * 0.97, b.v - 20 * h);
        }
      }

      // ---- who is in front of whom (for the taunts), a few times a second ----
      if (running && !plDone && stepN % 6 === 0) {
        for (const r of list) {
          if (!r.active || r.finished !== null) continue;
          const dms = r.ms - plMsLast, was = r.ahead;
          if (dms > 2.5) r.ahead = true; else if (dms < -2.5) r.ahead = false;
          if (was !== r.ahead && clock > 4 && sayCd <= 0 && Math.abs(dms) < 12 && (r.x - px) ** 2 + (r.z - pz) ** 2 < 400 && Math.random() < 0.75 && r.st === 'drive') {
            const lines = r.ahead ? r.def.say.pass : r.def.say.passed, ln = lines[Math.floor(Math.random() * lines.length)];
            r.say = ln; r.sayT = 2.8; sayCd = 7;
            events.push({ type: 'say', rival: r, line: ln, passed: !r.ahead });
          }
        }
      }
      costAcc += performance.now() - t0;
    },

    /** The player's place in the race right now (1..6). */
    standings(plMs, plFinished) {
      let pos = 1;
      for (const r of list) if (r.active && (r.finished !== null ? !plFinished || r.finished < plFinished : !plFinished && r.ms > plMs)) pos++;
      return pos;
    },
    /** The finishing order once the player is home. Whoever is still out there gets the time they are on course for. */
    results(plTime) {
      const out = [{ you: true, time: plTime, est: false }];
      for (const r of list) {
        if (!r.active) continue;
        let t = r.finished, est = false;
        if (t === null) { est = true; const avg = clamp((r.ms - track.sStart) / Math.max(clock, 1), 8, 16); t = Math.max(plTime + 0.4, clock + (FIN_MS - r.ms) / avg); }
        out.push({ rival: r, def: r.def, time: t, est, soi: r.usedSoi, crashes: r.crashes });
      }
      out.sort((a, b) => a.time - b.time);
      out.forEach((o, i) => { o.pos = i + 1; });
      return out;
    },

    /** Once per drawn frame: the blend of the last two steps -> the models, the wheels, the flames, the name tags. */
    update(dt, alpha, camera) {
      const t0 = performance.now();
      let nF = 0, nR = 0, nFl = 0;
      if (mode === 'race') {
        camera.getWorldDirection(_v); const cx = camera.position.x, cz = camera.position.z, cl = Math.hypot(_v.x, _v.z) || 1, cfx = _v.x / cl, cfz = _v.z / cl;
        time += dt;
        for (const r of list) {
          const g = r.g;
          if (!r.active || r.st === 'gone') { if (g.visible) g.visible = false; r.tag.show = false; continue; }
          const jump = (r.x - r.px) ** 2 + (r.z - r.pz) ** 2 > 4, a = jump ? 1 : alpha;
          const x = r.px + (r.x - r.px) * a, z = r.pz + (r.z - r.pz) * a, hd = r.ph + wrapPi(r.h - r.ph) * a + r.pspin + (r.spin - r.pspin) * a;
          const roll = r.proll + (r.roll - r.proll) * a, hop = r.phop + (r.hop - r.phop) * a, lift = r.plift + (r.lift - r.plift) * a;
          const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz, vis = d2 < VIEW * VIEW && dx * cfx + dz * cfz > -9;
          if (g.visible !== vis) g.visible = vis;
          r.tag.show = false;
          if (!vis) continue;
          // attitude: on two wheels it turns about the line from the front wheel to the rear wheel that stays down;
          // rolled over it lies on its side
          _qy.setFromAxisAngle(_up, -hd);
          let ox = 0, oy = hop, oz = 0;
          if (Math.abs(roll) > 0.01) { _ql.setFromAxisAngle(_fw, roll); oy += Math.abs(Math.sin(roll)) * 0.7; }
          else if (lift > 0.005) {
            const sd = r.liftSide, ang = sd * 0.33 * lift * lift * (3 - 2 * lift);
            _ax.set(-sd * HALF_TRACK, 0, AXLE_R - AXLE_F).normalize(); _ql.setFromAxisAngle(_ax, ang);
            _pv.set(0, 0, AXLE_F).applyQuaternion(_ql); // the front contact point must stay put: shift by a - R a
            ox = -_pv.x; oy += -_pv.y; oz = AXLE_F - _pv.z;
          } else _ql.identity();
          _pv.set(ox, oy, oz).applyQuaternion(_qy);
          g.position.set(x + _pv.x, _pv.y, z + _pv.z);
          g.quaternion.copy(_qy).multiply(_ql);
          r.lean += (clamp(-r.latV * 0.014, -0.05, 0.05) - r.lean) * Math.min(1, dt * 8);
          r.body.rotation.z = r.lean;
          g.updateMatrix();
          // wheels
          r.steerVis += (clamp(r.latV * 0.09, -0.4, 0.4) - r.steerVis) * Math.min(1, dt * 10);
          const spinF = -r.odo / R_F, spinR = -r.odo / R_R;
          _m.compose(_pv.set(0, R_F, AXLE_F), _q.setFromEuler(_e.set(spinF, -r.steerVis, 0, 'YXZ')), _one); _m.premultiply(g.matrix); wF.setMatrixAt(nF++, _m);
          for (const sx of [-1, 1]) { _m.compose(_pv.set(sx * HALF_TRACK, R_R, AXLE_R), _q.setFromEuler(_e.set(spinR, 0, 0)), _one); _m.premultiply(g.matrix); wR.setMatrixAt(nR++, _m); }
          // boost flame
          if (r.boostT > 0 && r.st !== 'crash') {
            const k = Math.min(1, r.boostT / 0.4, (RIVAL.boostTime - r.boostT) / 0.15 + 0.2), f = 0.8 + 0.2 * Math.sin(time * 41 + r.i) * Math.sin(time * 17.3) + 0.12 * Math.sin(time * 9.1 + r.i * 2);
            _m.compose(_pv.set(0.46, 0.27, 1.63), _q.identity(), _sc.set(1 + 0.6 * k, 1 + 0.6 * k, (0.6 + 1.2 * f) * k)); _m.premultiply(g.matrix); flames.setMatrixAt(nFl++, _m);
          }
          // name tag: over the roof, in screen space (hud.js draws it)
          if (d2 < 60 * 60) {
            _pv.set(x, 2.62 + hop, z).project(camera);
            if (_pv.z < 1 && Math.abs(_pv.x) < 1.15 && Math.abs(_pv.y) < 1.2) { const t = r.tag; t.show = true; t.x = _pv.x; t.y = _pv.y; t.k = clamp(15 / Math.sqrt(d2), 0.5, 1.15); t.d = Math.sqrt(d2); }
          }
        }
      }
      wF.count = nF; wR.count = nR; flames.count = nFl; flames.visible = nFl > 0;
      if (nF) { wF.instanceMatrix.needsUpdate = true; wR.instanceMatrix.needsUpdate = true; }
      if (nFl) flames.instanceMatrix.needsUpdate = true;
      const cost = costAcc + performance.now() - t0; costAcc = 0;
      api.ms += (cost - api.ms) * 0.05; if (cost > api.msMax) api.msMax = cost;
    },
  };
  let time = 0;
  const _v = new THREE.Vector3(), _pv = new THREE.Vector3(), _ax = new THREE.Vector3(), _sc = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0), _fw = new THREE.Vector3(0, 0, 1);
  const _qy = new THREE.Quaternion(), _ql = new THREE.Quaternion(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
  api.reset('free');
  return api;
}
