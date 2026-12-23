// traffic.js — STAGE 3: Bangkok night traffic with drivers, and the people who cross the road.
//
//   const traffic = buildTraffic(scene, tex, M, track, city, audio);
//   traffic.list                       every vehicle of the pool ({ x, z, y, yaw, box }: physics.js follows them)
//   traffic.update(dt, player, cam)    player = { x, z, vx, vz, heading, path, s, lat, inside, active } (main.js)
//   traffic.reset(mode, player)        'race': the start is clear and the traffic flows ahead; 'free': all round
//   traffic.rivals = rivals.list       STAGE 5: the rival racers; every driver treats them as it treats the player
//   traffic.stats / traffic.ms         what is on the road, and what the drivers cost per frame (ms)
//
// How it works
//   * A fixed POOL of vehicles (no allocation while driving). Movers are spawned out of sight ahead of / behind the
//     player on the main road and put back in the pool when they fall far behind, run far ahead or reach the end.
//   * Drawing: one InstancedMesh per model for body / glow / glass, one for all wheels, one for all the lights the
//     drivers switch (brake, indicators, hazards, reversing). Only the vehicles near the camera are in the lists.
//   * Every thing in the way on the main road is an ITEM { s, lat, hw, back, front, speed }: movers, parked cars, stalls
//     in the kerb lane, the tuk-tuk, a red light / zebra "wall", a vehicle crossing a junction. A driver looks for the
//     nearest item ahead that overlaps its own width (so lane changes, filtering bikes and half-in-lane cars all work
//     the same way) and follows it with the IDM car-following model. Lane changes: is the next lane faster (MOBIL-ish),
//     and is there room in front and behind?
//   * Personalities (KIND): motorbike taxis ride the lane lines and filter, taxis pull in to the kerb with their hazards
//     on, buses and songthaews call at stops, tuk-tuks push in, private cars plod.
//   * Junctions: a simple phase per crossing road. Red on Yaowarat = people on the zebra + cross traffic (straight over
//     or turning in); some movers turn off. Zebras away from junctions run their own little phase.
//   * Soi Texas: a few slow motorbikes up and down, and people wandering across.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Batch, G, rng } from './kit.js';
import { buildModels } from './vehicles.js';
import { buildTukTuk, spinWheels } from './tuktuk.js';
import { wheelGeo } from './parts.js';
import { addPerson } from './human.js';

/** How many movers the main road should carry around the player, and how far the "world" of traffic reaches. */
// STAGE 4: a RACE carries fewer movers than FREE DRIVE (`race` / `free` -> `main` in reset()), so a tidy run is under two minutes;
// new traffic appears a little further into the haze (far 236..276 m, drawn to 262 m: ~88% fog).
export const DENSITY = { main: 36, race: 25, free: 36, ahead: 0.72, far: 236, behind: 60, dropAhead: 292, dropBehind: 110, view: 262 };

// IDM + lane-change character per kind of vehicle.
//   v0 cruise range (m/s), T headway (s), a accel, b comfy braking, s0 standstill gap, lc = how much faster the next lane
//   must be before it bothers, latV = how fast it moves sideways, rear = how much room it leaves the one behind (x)
const KIND = {
  taxi: { v0: [9.5, 12], T: 1.05, a: 2.2, b: 3, s0: 2, lc: 0.35, latV: 1.6, rear: 1, hw: 0.9, horn: 'taxi' },
  car: { v0: [8.5, 10.5], T: 1.5, a: 1.7, b: 2.5, s0: 2.4, lc: 0.65, latV: 1.3, rear: 1.4, hw: 0.9, horn: 'car' },
  bus: { v0: [7, 8.5], T: 1.6, a: 1.1, b: 2.2, s0: 2.8, lc: 0.8, latV: 1.0, rear: 1.2, hw: 1.25, horn: 'bus' },
  song: { v0: [8, 9.5], T: 1.3, a: 1.5, b: 2.5, s0: 2.4, lc: 0.5, latV: 1.3, rear: 1.1, hw: 0.9, horn: 'song' },
  bike: { v0: [10.5, 14], T: 0.55, a: 3.4, b: 4.5, s0: 1.0, lc: 0.08, latV: 2.8, rear: 0.5, hw: 0.36, horn: 'bike' },
  tuk: { v0: [11.5, 13.5], T: 0.7, a: 2.8, b: 4, s0: 1.3, lc: 0.12, latV: 2.2, rear: 0.55, hw: 0.72, horn: 'tuk' },
};
const KERB_BIAS = 0.55;       // the kerb lanes are for stopping: a mover only uses one when it really helps
const PL_HW = 0.74, PL_HL = 1.65; // the tuk-tuk as an item
const BUCKET = 20;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function buildTraffic(scene, tex, M, track, city, audio) {
  const main = track.main, LANES = main.lanes, V = tex.veh.rects, TD = track.desc.traffic, LEN = main.len;
  // STAGE 6b: a closed main road (lap tracks) has no end: the traffic goes round and round. Metres along it are compared
  // the short way round (`rel`); nothing below reaches further than half a lap.
  const LOOP = !!main.closed, HALF = LEN / 2, NB = Math.ceil(LEN / 20);
  const rel = LOOP ? (d) => { d %= LEN; return d > HALF ? d - LEN : d < -HALF ? d + LEN : d; } : (d) => d;
  const wrap = (s) => ((s % LEN) + LEN) % LEN;
  const S0 = track.sStart, END = LOOP ? Infinity : main.len - (TD.endMargin ?? 34);
  DENSITY.race = TD.density.race; DENSITY.free = TD.density.free; DENSITY.main = DENSITY.race;
  // ---- the carriageways ("ways"): A = the main road the way the race goes. A two-way road has B as well: the oncoming
  // side, in its OWN road coordinates (track.opp: the same line the other way round, s' = len - s, lat' = -lat), so every
  // driver, whichever way it is going, sees lanes at the same offsets, a kerb on the same side and the road ahead as +s. ----
  const mkWay = (path, mir) => ({
    path, mir, lanes: LANES, bikeSlots: TD.bikeSlots, bikeCentres: new Set(TD.bikeCentres), kerbSlots: new Set(TD.kerbSlots), kerbSides: TD.kerbSides,
    dyn: [], END, cr: [], forks: [], keep: [], busStops: [], n: 0, nAhead: 0, nBikes: 0, focus: 0, spawnCd: 0,
    pl: { s: 0, lat: 0, hw: PL_HW, back: PL_HL, front: PL_HL, speed: 0, player: true, on: false },
    endWall: { s: LEN - 9, lat: 0, hw: 30, bl: 0, bw: 30, back: 0, front: 0, speed: 0, wall: true }, // the road ends (Saphan Han)
  });
  const WA = mkWay(main, false), WB = track.opp ? mkWay(track.opp, true) : null, ways = WB ? [WA, WB] : [WA];
  const wayOf = (p) => (p === main ? WA : WB && p === WB.path ? WB : null);
  const DB = TD.opp || { race: 12, free: 16 }; // the oncoming side's own density
  const R = rng(2024);
  const rr = (a, b) => a + R() * (b - a);
  const models = buildModels(tex);
  const list = [];           // every vehicle (parked ones too)
  const pool = [];           // the ones with drivers
  const _o = {}, _p = {};

  // =====================================================================================================
  // static things in the way, per path, in 20 m buckets: parked vehicles + whatever the city stood on the carriageway
  // =====================================================================================================
  const statics = new Map(); // path -> [bucket] -> [item]
  const addStatic = (path, it) => {
    let arr = statics.get(path); if (!arr) { arr = []; statics.set(path, arr); }
    if (LOOP && path === main) { for (let b = Math.floor((it.s - it.back) / BUCKET), b1 = Math.floor((it.s + it.front) / BUCKET); b <= b1; b++) { const k = ((b % NB) + NB) % NB, B = arr[k] || (arr[k] = []); if (!B.includes(it)) B.push(it); } return; }
    for (let b = Math.max(0, Math.floor((it.s - it.back) / BUCKET)); b <= Math.floor((it.s + it.front) / BUCKET); b++) (arr[b] || (arr[b] = [])).push(it);
  };
  {
    const near = [];
    const take = (ob, soft) => {
      if (ob.shape === 'hull') return;
      for (const r of track.near(ob.x, ob.z, near)) {
        const p = r.path; if (p.kind === 'ring' || r.over > 0.5) continue;
        const a = (ob.yaw || 0) + p.at(r.s, _o).h, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a));
        const hx = ob.shape === 'cyl' ? ob.r : ob.hx ?? 0.3, hz = ob.shape === 'cyl' ? ob.r : ob.hz ?? 0.3;
        const el = ca * hx + sa * hz, es = sa * hx + ca * hz;
        if (Math.abs(r.lat) - el > p.halfAt(r.s) - 0.25) continue; // on the pavement
        if (soft && p.kind !== 'soi') continue;                    // tables and stools only matter to the soi's bikes
        if (WB && p === main) { // two-way: each side keeps its own list (the far side's in its own, mirrored, coordinates)
          if (r.lat - el < 0) addStatic(main, { s: r.s, lat: r.lat, hw: el, back: es, front: es, speed: 0, fixed: true });
          if (r.lat + el > 0) addStatic(WB.path, { s: LEN - r.s, lat: -r.lat, hw: el, back: es, front: es, speed: 0, fixed: true });
        } else addStatic(p, { s: r.s, lat: r.lat, hw: el, back: es, front: es, speed: 0, fixed: true });
      }
    };
    for (const c of city.physics.chunks) for (const ob of c.statics) take(ob, false);
    // STAGE 6b: where the road narrows (Khao San) the outer lanes are shut: a long "parked" item either side, so the drivers
    // merge before it exactly as they pull out round a parked car, and nobody stops at the kerb or is spawned in there
    if (main.hr) {
      const need = Math.max(...LANES.map(Math.abs)) + 1.3, edge = main.halfMin - 1.3; // (the lane lines by the kerbs go too: the strip's edges belong to people on foot)
      for (let i = 0, a = -1; i <= main.n; i++) {
        const shut = i < main.n && main.hr[i] < need;
        if (shut && a < 0) a = i;
        if (!shut && a >= 0) { for (const sd of [-1, 1]) addStatic(main, { s: a * main.ds, lat: sd * (edge + 4), hw: 4, back: 1, front: (i - a) * main.ds, speed: 0, fixed: true, closure: true }); a = -1; }
      }
    }
    for (const ob of city.physics.props) take({ shape: 'cyl', r: 0.45, x: ob.x, z: ob.z }, true);
  }
  /** Is the band lat +- hw free of fixed things between s0 and s1? */
  const bandFree = (path, lat, hw, s0, s1) => {
    const arr = statics.get(path); if (!arr) return true;
    if (LOOP && path === main) {
      const c = (s0 + s1) / 2, h = (s1 - s0) / 2;
      for (let b = Math.floor(s0 / BUCKET), b1 = Math.floor(s1 / BUCKET); b <= b1; b++) {
        const B = arr[((b % NB) + NB) % NB]; if (!B) continue;
        for (let i = 0; i < B.length; i++) { const it = B[i], d = rel(it.s - c); if (d + it.front > -h && d - it.back < h && Math.abs(it.lat - lat) < it.hw + hw) return false; }
      }
      return true;
    }
    for (let b = Math.max(0, Math.floor(s0 / BUCKET)); b <= Math.floor(s1 / BUCKET); b++) {
      const B = arr[b]; if (!B) continue;
      for (let i = 0; i < B.length; i++) { const it = B[i]; if (it.s + it.front > s0 && it.s - it.back < s1 && Math.abs(it.lat - lat) < it.hw + hw) return false; }
    }
    return true;
  };

  // =====================================================================================================
  // the fleet: models drawn instanced; three tuk-tuks as their own little groups
  // =====================================================================================================
  const R0 = 0.315, W0 = 0.2; // the shared wheel is modelled at taxi size and scaled per instance
  const sets = {};            // model name -> { model, vehicles: [], body, glow, glass, attr }
  let wheelSlots = 0;
  const make = (key, kind, opt = {}) => {
    const m = models[key];
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    const bb = m.geometry.boundingBox, K = kind ? KIND[kind] : null;
    const set = sets[key] || (sets[key] = { model: m, vehicles: [] });
    const v = {
      id: list.length, key, kind, K, set, tuk: null, wheels: m.wheels, L: m.L,
      active: false, fixed: false, path: null, dir: 1, s: 0, lat: 0, latT: 0, latV: 0, slot: 0, off: 0, speed: 0, acc: 0, cruise: 0, odo: 0,
      x: 0, z: 0, y: -40, yaw: 0, yawOff: 0, vis: false, d2: 1e9,
      box: { min: bb.min.toArray(), max: bb.max.toArray() },
      hw: K ? K.hw : (bb.max.x - bb.min.x) / 2, front: -bb.min.z, back: bb.max.z,
      // driver state
      st: 'off', timer: 0, think: 0, stop: null, stopT: 0, lastStop: null, turn: null, man: null, run: null, go: false, route: null, jn: null,
      ind: 0, brake: false, brakeT: 0, rev: false, haz: false, still: 0, why: '', ld: null, plT: 0, hornCd: 0, crashT: 0, crashCd: 0, s0x: 0, pull: false,
      phase: R(), mi: { s: 0, lat: 0, hw: 0, back: 0, front: 0, speed: 0, cross: true }, ...opt,
    };
    wheelSlots += m.wheels.length;
    set.vehicles.push(v); list.push(v);
    if (kind) pool.push(v);
    return v;
  };
  const makeTuk = (colors) => {
    const g = buildTukTuk(M, tex, { banner: 'rivalBanner', plate: 'plateTaxi', stripes: 'rivalStripes', lettering: 'rivalLettering', ...colors });
    { // stage 6: three draws fewer for each: the steering column rides in the shell's mesh, the lamp halos in the road glow's (as the rivals' do)
      const ud = g.userData, shell = ud.body.children.find((o) => o.name === 'shell'), st = ud.steer.children.find((o) => o.name === 'steering');
      st.geometry.translate(0, 0, ud.steer.position.z);
      const merged = mergeGeometries([shell.geometry, st.geometry], false);
      if (merged) { shell.geometry.dispose(); st.geometry.dispose(); shell.geometry = merged; ud.steer.remove(st); } else st.geometry.translate(0, 0, -ud.steer.position.z);
      const gg = mergeGeometries([ud.glow.geometry, ud.halo.geometry], false);
      if (gg) { ud.glow.geometry.dispose(); ud.halo.geometry.dispose(); ud.glow.geometry = gg; ud.body.remove(ud.halo); }
    }
    g.visible = false; scene.add(g);
    g.traverse((o) => { if (o.isMesh && !/^(body|shell|glow|halo)/.test(o.name)) o.layers.set(1); }); // the small parts stay out of the road reflection
    const K = KIND.tuk;
    const v = {
      id: list.length, key: 'tuk', kind: 'tuk', K, set: null, tuk: g, wheels: [], L: { x: 0.5, y: 0.78, zTail: 1.58, zHead: -1.62 },
      active: false, fixed: false, path: null, dir: 1, s: 0, lat: 0, latT: 0, latV: 0, slot: 0, off: 0, speed: 0, acc: 0, cruise: 0, odo: 0,
      x: 0, z: 0, y: -40, yaw: 0, yawOff: 0, vis: false, d2: 1e9,
      box: { min: [-0.72, 0, -1.65], max: [0.72, 2.05, 1.6] }, hw: K.hw, front: 1.65, back: 1.6,
      st: 'off', timer: 0, think: 0, stop: null, stopT: 0, lastStop: null, turn: null, man: null, run: null, go: false, route: null, jn: null,
      ind: 0, brake: false, brakeT: 0, rev: false, haz: false, still: 0, why: '', ld: null, plT: 0, hornCd: 0, crashT: 0, crashCd: 0, s0x: 0, pull: false,
      phase: R(), mi: { s: 0, lat: 0, hw: 0, back: 0, front: 0, speed: 0, cross: true },
    };
    list.push(v); pool.push(v);
    return v;
  };

  const setPose = (v) => {
    const p = v.path, o = p.at(v.s, _o), h = o.h + (v.dir < 0 ? Math.PI : 0) + v.yawOff, c = Math.cos(o.h), sn = Math.sin(o.h);
    v.x = o.x + c * v.lat; v.z = o.z + sn * v.lat; v.yaw = -h;
  };

  // ---- parked at the kerb, all along the route (never across a junction mouth), as in stage 2 --------------------
  {
    const PK = TD.parked, parked = PK.keys, PLAT = TD.parkLat;
    const RP = rng(2024);
    /** Park one at the kerb of the main road. side = +1 / -1 in the race's own road coordinates (a two-way road: +1 = the far kerb, facing the other way). */
    const park = (key, ss, side, hw) => {
      const v = make(key, null), far = WB && side > 0;
      Object.assign(v, { active: true, fixed: true, path: far ? WB.path : main, s: far ? LEN - ss : ss, lat: far ? -PLAT : side * PLAT, st: 'parked', y: 0 });
      setPose(v);
      v.hw = hw ?? Math.min(v.hw, key === 'bus' ? 1.3 : 0.95); // (the bounding box counts the mirrors)
      addStatic(v.path, { s: v.s, lat: v.lat, hw: v.hw, back: v.back, front: v.front, speed: 0, fixed: true });
    };
    for (let i = 0, s = track.sOf(PK.from); i < parked.length && s < track.sOf(PK.to); i++, s += PK.step[0] + RP() * PK.step[1]) {
      const side = PK.sides ? PK.sides[i % PK.sides.length] : i % 2 ? -1 : 1;
      let ss = s;
      if (PK.avoid && PK.avoid.some((q) => Math.abs(rel(track.sOf(q.at) - ss)) < q.r)) continue;
      for (let k = 0; k < 8 && (track.inCorridor(...main.w(side * (main.halfRoad + 1), ss - 7), { except: main, margin: 3 }) || track.inCorridor(...main.w(side * (main.halfRoad + 1), ss + 7), { except: main, margin: 3 })); k++) ss += 9;
      park(parked[i], ss, side);
    }
    // two more at the kerb by the start line (stage 3: the first stretch was bare)
    for (const [key, at, side] of PK.extra || []) park(key, track.sOf(at), side, 0.95);
    // round the edge of Odeon Circle: a taxi rank, a songthaew and the motorbike-taxi stand (stage 3: the circle was empty)
    if (track.ring && PK.ring) {
      const ring = track.ring, c = ring.circle, out = Math.hypot(ring.w(1, 0)[0] - c.x, ring.w(1, 0)[1] - c.z) > c.r ? 1 : -1;
      const rank = PK.ring;
      for (let i = 0, s = 3; i < rank.length && s < ring.len - 5; s += rank[i] === 'bike' ? 1.3 : 6.4) {
        const lat = out * (ring.halfRoad - (rank[i] === 'bike' ? 0.9 : 1.25)), [x, z] = ring.w(lat, s);
        if (track.inCorridor(x, z, { except: ring, margin: 4.5 })) { s += 3; continue; }
        const v = make(rank[i], null), bike = rank[i] === 'bike';
        Object.assign(v, { active: true, fixed: true, path: ring, s, lat, st: 'parked', y: 0, yawOff: bike ? -out * 1.2 : 0 }); // (bikes nose in to the kerb)
        setPose(v); v.yawOff = 0;
        if (rank[i + 1] !== rank[i] || !bike) s += 5 + ((i * 7) % 5) * 1.7;
        i++;
      }
    }
    // a couple parked just inside the crossing roads
    if (PK.cross) track.cross.forEach((c, i) => {
      if (c.sMain === undefined) return;
      const v = make(PK.cross[i % 2], null), rev = i % 2 === 1;
      Object.assign(v, { active: true, fixed: true, path: c, s: c.capEnd ? c.len - 26 : 24, lat: (i % 2 ? -1 : 1) * (c.halfRoad - 1.05), dir: rev ? -1 : 1, st: 'parked', y: 0 });
      setPose(v);
      v.hw = 0.95;
      addStatic(c, { s: v.s, lat: v.lat, hw: v.hw, back: Math.max(v.back, v.front), front: Math.max(v.back, v.front), speed: 0, fixed: true });
    });
  }
  // ---- the drivers' pool ---------------------------------------------------------------------------------------
  for (const [n, ...row] of TD.pool) for (let i = 0; i < n; i++) for (const [key, kind] of row) make(key, kind);
  const TUKS = [
    { body: 0x16a04a, roof: 0x0f7a38, seat: 0x26262c, led: 0x3dff8a, under: 0x3dff8a, trim: 0xffe14a, driver: 0xe8c020 },
    { body: 0xe0a012, roof: 0xb87808, seat: 0x7a1420, led: 0xffd040, under: 0xff7a20, trim: 0xff3020, driver: 0xf0f0f0 },
    { body: 0xc8202c, roof: 0x8a1018, seat: 0x1c1c22, led: 0xff5a8a, under: 0x6a5aff, trim: 0xf0f0f0, driver: 0x3a6ac2 },
  ];
  for (let i = 0; i < (TD.tuks ?? 3); i++) makeTuk(TUKS[i % 3]);

  // ---- drawing -----------------------------------------------------------------------------------------------
  const group = new THREE.Group(); group.name = 'traffic'; scene.add(group);
  // Each model's body twice: NEAR (also in the wet-road reflection and the reflection probes) and FAR (main camera
  // only). Halos and glass once, for all of them. `all` lists the near ones first, so the near body just draws fewer.
  const NEAR2 = 85 * 85, WHEEL2 = 75 * 75;
  for (const key of Object.keys(sets)) {
    const set = sets[key], m = set.model, n = set.vehicles.length;
    const attr = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); a.setUsage(THREE.DynamicDrawUsage); return a; };
    const inst = (geo, mat, name, order, at, layer) => {
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      mesh.instanceMatrix = at; mesh.name = key + ':' + name; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = order; mesh.count = 0;
      if (layer === 1) mesh.layers.set(1); else mesh.layers.enable(3); // (3 = what the reflection probes see: probe.js LAYER)
      group.add(mesh); return mesh;
    };
    set.all = attr(); set.farAttr = attr(); set.farList = [];
    set.near = inst(m.geometry, M.veh, 'body', 0, set.all, 0);
    set.far = inst(m.geometry, M.veh, 'bodyFar', 0, set.farAttr, 1);
    set.rest = [inst(m.glow, M.glow, 'glow', 3, set.all, 0)];
    if (m.glass) set.rest.push(inst(m.glass, M.vehGlass, 'glass', 1, set.all, 1));
  }
  const wheelMesh = new THREE.InstancedMesh(wheelGeo(V, R0, W0, { slots: 5 }), M.veh, wheelSlots);
  wheelMesh.name = 'trafficWheels'; wheelMesh.frustumCulled = false; wheelMesh.matrixAutoUpdate = false; wheelMesh.layers.set(1); // (not in the reflection)
  wheelMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(wheelMesh);
  // the lights the drivers work: one soft dot per lamp that is on right now
  const LIGHTS = 420;
  const lightGeo = new Batch().add(G.plane, { uv: tex.glow.dot, color: 0xffffff, bright: 1 }).geometry();
  const lightMesh = new THREE.InstancedMesh(lightGeo, M.glow, LIGHTS);
  lightMesh.name = 'trafficLights'; lightMesh.frustumCulled = false; lightMesh.matrixAutoUpdate = false; lightMesh.renderOrder = 4; lightMesh.count = 0;
  lightMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lightMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(LIGHTS * 3), 3); lightMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  group.add(lightMesh);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qy = new THREE.Quaternion(), eu = new THREE.Euler(), pv = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let nLights = 0, blinkT = 0;
  const lamp = (v, lx, ly, lz, size, r, g, b, front) => {
    if (nLights >= LIGHTS) return;
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), a = lightMesh.instanceMatrix.array, o = nLights * 16, f = front ? -1 : 1;
    a[o] = c * size * f; a[o + 1] = 0; a[o + 2] = -s * size * f; a[o + 3] = 0;
    a[o + 4] = 0; a[o + 5] = size; a[o + 6] = 0; a[o + 7] = 0;
    a[o + 8] = s * f; a[o + 9] = 0; a[o + 10] = c * f; a[o + 11] = 0;
    a[o + 12] = v.x + lx * c + lz * s; a[o + 13] = ly; a[o + 14] = v.z - lx * s + lz * c; a[o + 15] = 1;
    const col = lightMesh.instanceColor.array, k = nLights * 3;
    col[k] = r; col[k + 1] = g; col[k + 2] = b;
    nLights++;
  };
  /** Write the instance lists: vehicles near the camera, their wheels, their lit lamps. */
  const draw = () => {
    for (const key in sets) {
      const set = sets[key], A = set.all.array, F = set.farAttr.array, fl = set.farList; let n0 = 0, n1 = 0;
      const put = (a, o, v) => {
        const c = Math.cos(v.yaw), s = Math.sin(v.yaw);
        a[o] = c; a[o + 1] = 0; a[o + 2] = -s; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = 1; a[o + 6] = 0; a[o + 7] = 0;
        a[o + 8] = s; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0; a[o + 12] = v.x; a[o + 13] = 0; a[o + 14] = v.z; a[o + 15] = 1;
      };
      for (const v of set.vehicles) { if (!v.vis) continue; if (v.d2 < NEAR2) put(A, n0++ * 16, v); else fl[n1++] = v; }
      for (let i = 0; i < n1; i++) { put(F, i * 16, fl[i]); put(A, (n0 + i) * 16, fl[i]); }
      set.near.count = n0; set.near.visible = n0 > 0;
      set.far.count = n1; set.far.visible = n1 > 0;
      for (const m of set.rest) { m.count = n0 + n1; m.visible = n0 + n1 > 0; }
      if (n0 + n1) set.all.needsUpdate = true;
      if (n1) set.farAttr.needsUpdate = true;
    }
    let n = 0; nLights = 0;
    const on = blinkT % 0.72 < 0.38;
    for (const v of list) {
      if (v.tuk) {
        const g = v.tuk;
        if (g.visible !== v.vis) g.visible = v.vis;
        if (v.vis) { g.position.set(v.x, 0, v.z); g.rotation.y = v.yaw; spinWheels(g, v.odo); }
      }
      if (!v.vis) continue;
      if (v.wheels.length && v.d2 < WHEEL2) {
        const c = Math.cos(v.yaw), sn = Math.sin(v.yaw);
        qy.setFromAxisAngle(up, v.yaw);
        for (const w of v.wheels) {
          const k = w.r / R0;
          q.setFromEuler(eu.set(-v.odo / w.r, 0, 0)).premultiply(qy);
          m4.compose(pv.set(v.x + w.x * c + w.z * sn, w.r, v.z - w.x * sn + w.z * c), q, sc.set(w.w, k, k));
          wheelMesh.setMatrixAt(n++, m4);
        }
      }
      if (v.fixed || v.d2 > 150 * 150) continue;
      const L = v.L; if (!L) continue;
      const bike = !!L.bike;
      if (v.brake) { if (bike) lamp(v, 0, L.y, L.zTail + 0.06, 0.62, 1.5, 0.05, 0.09); else { lamp(v, -L.x, L.y, L.zTail + 0.07, 0.78, 1.45, 0.05, 0.09); lamp(v, L.x, L.y, L.zTail + 0.07, 0.78, 1.45, 0.05, 0.09); } }
      if (v.rev && !bike) { lamp(v, -L.x * 0.55, L.y - 0.03, L.zTail + 0.08, 0.5, 1.2, 1.2, 1.3); lamp(v, L.x * 0.55, L.y - 0.03, L.zTail + 0.08, 0.5, 1.2, 1.2, 1.3); }
      if (on && (v.haz || v.ind)) {
        const ox = bike ? 0.13 : L.x + 0.1, sz = bike ? 0.4 : 0.62;
        for (let sd = -1; sd <= 1; sd += 2) {
          if (!v.haz && sd !== v.ind) continue;
          lamp(v, sd * ox, L.y + (bike ? -0.02 : 0), L.zTail + 0.09, sz, 1.5, 0.62, 0.06);
          lamp(v, sd * ox, L.y - (bike ? -0.2 : 0.07), L.zHead - 0.09, sz, 1.5, 0.62, 0.06, true);
        }
      }
    }
    wheelMesh.count = n; wheelMesh.instanceMatrix.needsUpdate = true;
    lightMesh.count = nLights; lightMesh.visible = nLights > 0;
    lightMesh.instanceMatrix.needsUpdate = true; lightMesh.instanceColor.needsUpdate = true;
  };

  // =====================================================================================================
  // people who cross: a few walkers moved by hand (the walk cycle + the jump-clear are the crowd's vertex shader)
  // =====================================================================================================
  const WALKERS = 14, peds = [], pedSets = [];
  {
    const PT = tex.people.rects, speeds = [1.75, 1.95, 2.15, 1.85, 1.6];
    for (let k = 0; k < speeds.length; k++) {
      const b = new Batch({ shade: 0, uv: PT.white, anim: true }); b.T = PT;
      const RW = rng(900 + k * 37);
      addPerson(b, 0, 0, 0, RW, { pose: k % 3 === 1 ? 'bag' : 'down', anim: [0, 0, RW() * 6.28, speeds[k]] });
      const mesh = new THREE.InstancedMesh(b.geometry(), M.walker, 3);
      mesh.name = 'walker'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.count = 0; mesh.layers.set(1);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      group.add(mesh);
      pedSets.push({ mesh, speed: speeds[k], peds: [] });
    }
    for (let i = 0; i < WALKERS; i++) {
      const set = pedSets[i % pedSets.length];
      const p = { set, active: false, x: 0, z: 0, dx: 0, dz: 1, d: 0, len: 0, wait: 0, r0: 0, r1: 0, owner: null, path: null, it: { s: 0, lat: 0, hw: 1.1, back: 0.9, front: 0.9, speed: 0, ped: true } };
      set.peds.push(p); peds.push(p);
    }
  }
  /** Walk from (x0, z0) to (x1, z1). r0..r1 = the part of the walk (m) that is on a carriageway; owner = who waits for it. */
  const walk = (x0, z0, x1, z1, wait = 0, r0 = 0, r1 = 0, owner = null) => {
    let p = null;
    const k0 = Math.floor(R() * peds.length);
    for (let i = 0; i < peds.length; i++) { const c = peds[(k0 + i) % peds.length]; if (!c.active) { p = c; break; } }
    if (!p) return null;
    const len = Math.hypot(x1 - x0, z1 - z0) || 1;
    Object.assign(p, { active: true, x: x0, z: z0, dx: (x1 - x0) / len, dz: (z1 - z0) / len, d: 0, len, wait, r0, r1, owner, path: null });
    return p;
  };
  const updatePeds = (dt) => {
    for (const set of pedSets) {
      let n = 0;
      for (const p of set.peds) {
        if (!p.active) continue;
        if (p.wait > 0) { p.wait -= dt; continue; } // still inside the shop
        p.d += set.speed * dt;
        if (p.d >= p.len) { p.active = false; continue; }
        p.x += p.dx * set.speed * dt; p.z += p.dz * set.speed * dt;
        const yaw = Math.atan2(-p.dx, -p.dz), c = Math.cos(yaw), s = Math.sin(yaw), a = set.mesh.instanceMatrix.array, o = n * 16;
        a[o] = c; a[o + 1] = 0; a[o + 2] = -s; a[o + 3] = 0; a[o + 4] = 0; a[o + 5] = 1; a[o + 6] = 0; a[o + 7] = 0;
        a[o + 8] = s; a[o + 9] = 0; a[o + 10] = c; a[o + 11] = 0; a[o + 12] = p.x; a[o + 13] = p.d > p.r0 - 0.25 && p.d < p.r1 + 0.25 ? -0.15 : 0.005; a[o + 14] = p.z; a[o + 15] = 1;
        n++;
      }
      set.mesh.count = n; set.mesh.visible = n > 0;
      if (n) set.mesh.instanceMatrix.needsUpdate = true;
    }
  };
  /** Is anyone who belongs to `owner` on (or about to step onto) the carriageway? */
  const pedsOnRoad = (owner) => { for (const p of peds) if (p.active && p.owner === owner && p.d < p.r1) return true; return false; };

  // =====================================================================================================
  // junctions + zebra crossings: a phase each. Red on Yaowarat = a "wall" item across the road at the stop line.
  // =====================================================================================================
  const crossings = [];
  const mkCrossing = (zs, cycle, offset, c = null) => {
    const X = { zs, cycle, t: offset, red: false, tr: 0, wall: { s: zs - 2.7, lat: 0, hw: 30, bl: 0, bw: 30, back: 0, front: 0, speed: 0, wall: true }, c, pedsOut: false, spawned: false, goDir: 0, busy: 0, heavy: !!(c && c.def && c.def.heavy) };
    if (c) {
      // where the crossing road meets Yaowarat's centre line, measured along the crossing road
      const o = main.at(c.sMain, {}); let bi = 0, bd = 1e9;
      for (let i = 0; i <= c.n; i++) { const d = (c.px[i] - o.x) ** 2 + (c.pz[i] - o.z) ** 2; if (d < bd) { bd = d; bi = i; } }
      X.sX = bi * c.ds; X.left = X.sX > 30; X.right = c.len - X.sX > 30;
      X.box0 = X.wall.s + 0.4; X.box1 = c.sMain + c.halfRoad + 5;
    }
    // the same crossing for each carriageway, in that carriageway's own metres: its stop line (a "wall" while it is red) and
    // the stretch to keep clear (lo..hi). The oncoming side stops beyond the junction, at its own zebra (zsB).
    if (WB) {
      X.zsB = c ? c.sMain + c.wall + 5 : zs;
      X.wallB = { s: LEN - X.zsB - 2.7, lat: 0, hw: 30, bl: 0, bw: 30, back: 0, front: 0, speed: 0, wall: true };
      WB.cr.push({ X, wall: X.wallB, zs: LEN - X.zsB, hi: c ? LEN - (c.sMain - c.halfRoad - 5) : LEN - X.zsB });
      if (c) X.box1 = X.zsB + 2.3; // (the box runs right up to the far stop line)
    }
    WA.cr.push({ X, wall: X.wall, zs, hi: c ? X.box1 : zs });
    crossings.push(X);
    return X;
  };
  for (const q of TD.crossings) {
    if (q.cross === 'all') track.cross.forEach((c, i) => mkCrossing(c.sMain - c.wall - 5, c.def.cycle ?? q.cycle, q.t + i * (q.tStep || 0), c));
    else mkCrossing(track.sOf(q.at), q.cycle, q.t);
  }
  for (const q of track.shortcuts) { WA.forks.push(q.sIn, q.sOut); if (WB) WB.forks.push(LEN - q.sIn, LEN - q.sOut); }
  for (const k of TD.keepClear || []) { const s = track.sOf(k.at); WA.keep.push({ s, bus: k.bus, taxi: k.taxi }); if (WB) WB.keep.push({ s: LEN - s, bus: k.bus, taxi: k.taxi }); }
  const nearCrossing = (W, s, m) => { for (const q of W.cr) if (s > q.zs - m && s < q.hi + m) return true; for (const f of W.forks) if (Math.abs(s - f) < m + 8) return true; return false; };
  const keepClear = (W, s, k) => { for (const q of W.keep) if (Math.abs(s - q.s) < q[k]) return true; return false; };

  // bus stops: stretches of kerb with nothing standing in them and a clear run in (the right-hand kerb has fewer stalls)
  const busStops = [];
  for (const W of ways) {
    const BS = TD.busStops, a = W.mir ? LEN - track.sOf(BS.to) : track.sOf(BS.from), b = W.mir ? LEN - track.sOf(BS.from) : track.sOf(BS.to);
    for (let s = a; s < b; s += 6) {
      if (W.busStops.length && s - W.busStops[W.busStops.length - 1].s < BS.gap) continue;
      if (nearCrossing(W, s, 30) || keepClear(W, s, 'bus')) continue;
      let side = 0;
      for (const sd of W.kerbSides) if (!side && bandFree(W.path, sd * TD.kerbBand, 1.6, s - 72, s + 14)) side = sd;
      if (side) { const bs = { s, side, W }; W.busStops.push(bs); busStops.push(bs); }
    }
  }
  { // the stop signs: a pole and a blue plate on the kerb
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
    const g = cv.getContext('2d');
    g.fillStyle = '#1846b0'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(6, 6, 116, 116);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 30px Kanit, sans-serif'; g.fillText('ป้ายรถ', 64, 44); g.fillText('ประจำทาง', 64, 78);
    g.font = '700 20px Kanit, sans-serif'; g.fillText('BUS STOP', 64, 108);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const plate = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.8, 0.8), new THREE.MeshBasicMaterial({ map: t, color: 0xb0b0b8 }), Math.max(1, busStops.length));
    const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 2.9, 6), new THREE.MeshBasicMaterial({ color: 0x565a66 }), Math.max(1, busStops.length));
    plate.material.userData.own = pole.material.userData.own = true;
    busStops.forEach((b, i) => {
      const o = b.W.path.at(b.s + 6, {}), [x, z] = b.W.path.w(b.side * TD.signLat, b.s + 6);
      m4.compose(pv.set(x, 2.75, z), q.setFromAxisAngle(up, -o.h + Math.PI / 2), sc.set(1, 1, 1)); plate.setMatrixAt(i, m4);
      m4.compose(pv.set(x, 1.45, z), q.identity(), sc.set(1, 1, 1)); pole.setMatrixAt(i, m4);
    });
    plate.count = pole.count = busStops.length; plate.name = 'busStopPlate'; pole.name = 'busStopPole';
    plate.frustumCulled = pole.frustumCulled = false; plate.layers.set(1); pole.layers.set(1);
    if (busStops.length) group.add(plate, pole);
  }

  // =====================================================================================================
  // the drivers
  // =====================================================================================================
  const dyn = WA.dyn;                   // items on the main road this frame (movers, tuk-tuk, walls, crossing vehicles); WB.dyn = the oncoming side's
  const plItem = WA.pl;
  const P = { x: 0, z: 0, vx: 0, vz: 0, on: false, sp: 0 }; // the tuk-tuk this frame
  let quiet = 0; // race start: nothing comes up from behind during the countdown
  let focus = S0, lastMainI = Math.round(S0 / main.ds), time = 0, spawnCd = 0, hornAt = -9;
  const sois = track.shortcuts.map((q) => ({ q, path: q.path, on: false, pedT: 4 }));
  const stats = { active: 0, main: 0, soi: 0, cross: 0, peds: 0, horns: 0, crashes: 0, lanechanges: 0, stops: 0, turns: 0, maxStill: 0, lights: 0 };
  let gapOut = 0, spOut = 0, whoOut = null;

  /** Nearest item ahead of v on the main road that overlaps the band lat +- hw. -> gapOut, spOut, whoOut */
  const lead = (v, lat, hw, mg) => {
    let gap = 1e9, sp = 0, who = null;
    const s = v.s, f = v.front, dyn = v.way.dyn;
    for (let i = 0; i < dyn.length; i++) {
      const it = dyn[i], d = LOOP ? rel(it.s - s) : it.s - s;
      if (d <= 0 || d > 95 || it === v) continue;
      const dl = it.bl - lat;
      if (dl >= it.bw + hw + mg || -dl >= it.bw + hw + mg) continue;
      if (it.wall && v.run === it) continue;
      const g = d - it.back - f;
      if (g < gap) { gap = g; sp = it.speed; who = it; }
    }
    const arr = statics.get(v.way.path);
    if (arr) for (let b = Math.floor(s / BUCKET), b1 = Math.floor((s + 75) / BUCKET); b <= b1; b++) {
      const B = arr[LOOP ? b % NB : b]; if (!B) continue;
      for (let i = 0; i < B.length; i++) {
        const it = B[i], d = LOOP ? rel(it.s - s) : it.s - s;
        if (d <= 0) continue;
        const dl = it.lat - lat;
        if (dl >= it.hw + hw + mg || -dl >= it.hw + hw + mg) continue;
        const g = d - it.back - f;
        if (g < gap) { gap = g; sp = 0; who = it; }
      }
    }
    gapOut = gap; spOut = sp; whoOut = who;
  };
  /** Room behind v in the band: true if whoever is coming up there need not brake hard. */
  const rearOK = (v, lat, hw, mg, k) => {
    const s = v.s, dyn = v.way.dyn;
    for (let i = 0; i < dyn.length; i++) {
      const it = dyn[i], d = LOOP ? rel(s - it.s) : s - it.s;
      if (d < 0 || d > 45 || it === v || it.wall) continue;
      const dl = it.bl - lat;
      if (dl >= it.bw + hw + mg || -dl >= it.bw + hw + mg) continue;
      const g = d - v.back - it.front, closing = it.speed - v.speed;
      if (g < (0.6 + (closing > 0 ? closing * 1.1 : 0) + it.speed * 0.12) * k) return false;
    }
    return true;
  };
  /** Is anything beside v (bumper to bumper or closer) in the band? */
  const alongside = (v, lat, hw, mg) => {
    const s = v.s, dyn = v.way.dyn;
    for (let i = 0; i < dyn.length; i++) {
      const it = dyn[i], d = LOOP ? rel(it.s - s) : it.s - s;
      if (it === v || it.wall || d > it.back + v.front + 0.7 || -d > it.front + v.back + 0.7) continue;
      const dl = it.bl - lat;
      if (dl < it.bw + hw + mg && -dl < it.bw + hw + mg) return true;
    }
    return false;
  };
  const idm = (v, gap, lsp, want) => {
    const K = v.K, sp = v.speed;
    if (gap <= 0.05) return -9;
    const free = want > 0.2 ? 1 - (sp / want) ** 4 : -1;
    const ss = K.s0 + v.s0x + Math.max(0, sp * K.T + (sp * (sp - lsp)) / (2 * Math.sqrt(K.a * K.b)));
    return clamp(K.a * (free - (ss / gap) ** 2), -9, K.a);
  };
  const slotsOf = (v) => (v.kind === 'bike' ? WA.bikeSlots : LANES);
  const kerbBias = (v, j) => (v.kind === 'bike' ? (WA.bikeCentres.has(j) ? 0.1 : 0) : WA.kerbSlots.has(j) ? KERB_BIAS : 0);
  const mgOf = (v) => (v.kind === 'bike' ? 0.08 : 0.22);

  const horn = (v, long = false) => {
    stats.horns++;
    if (time - hornAt < 0.12) return;
    hornAt = time;
    const dx = v.x - P.x, dz = v.z - P.z, d = Math.hypot(dx, dz);
    // pan: which side of the camera's view it is on (the camera looks roughly the way the tuk-tuk points)
    audio && audio.horn(v.K.horn, d, d > 1 ? (dx * Math.cos(P.h) + dz * Math.sin(P.h)) / d : 0, long);
  };

  /** Lane choice. urgent = swerving round the tuk-tuk. */
  const consider = (v, urgent) => {
    const sl = slotsOf(v), mg = mgOf(v), K = v.K, i0 = v.slot;
    let force = 0;
    if (v.stop) { const k = v.stop.side < 0 ? 0 : sl.length - 1; if (i0 !== k && rel(v.stop.s - v.s) < 55) force = k > i0 ? 1 : -1; }
    else if (v.pull) { const inner = v.lat < 0 ? 1 : sl.length - 2; if (i0 === 0 || i0 === sl.length - 1) force = inner > i0 ? 1 : -1; else v.pull = false; }
    if (v.turn && !force) { const k = v.turn.dir < 0 ? 0 : sl.length - 1; if (i0 === k) return; force = k > i0 ? 1 : -1; } // turning off: from the kerb lane
    lead(v, sl[i0] + v.off, v.hw, mg);
    const g0 = gapOut;
    if (!force && whoOut && whoOut.closure && g0 < 85) force = v.lat < 0 ? 1 : -1; // (stage 6b) its lane ends where the road narrows: merge in good time
    const a0 = idm(v, gapOut, spOut, v.cruise) - kerbBias(v, i0);
    let best = -1, bestA = -1e9;
    const blockedByFixed = whoOut && whoOut.fixed;
    for (let d = -1; d <= 1; d += 2) {
      const j = i0 + d;
      if (j < 0 || j >= sl.length || (force && d !== force)) continue;
      const c = sl[j] + v.off, hc = (v.lat + c) / 2, hh = v.hw + Math.abs(c - v.lat) / 2; // hc +- hh = everything it sweeps across
      if (alongside(v, hc, hh, mg) || !bandFree(v.way.path, c, v.hw + mg, v.s - v.back - 0.5, v.s + v.front + 1)) continue;
      lead(v, c, v.hw, mg);
      if (gapOut < 1.2 + v.speed * 0.25) continue;
      if (v.kind !== 'bike' && !force && WA.kerbSlots.has(j) && gapOut < (v.jam > 3 ? 14 : 55)) continue; // kerb lane: only with a good clear run (or to get round a blockage)
      const a = idm(v, gapOut, spOut, v.cruise) - kerbBias(v, j);
      const need = force ? -99 : urgent ? -0.5 : v.jam > 6 && blockedByFixed ? -99 : K.lc + (g0 > 60 ? 0.6 : 0);
      if (a - a0 <= need && !(force && d === force)) continue;
      if (!rearOK(v, hc, hh, mg, v.jam > 8 ? 0.2 : urgent ? 0.5 : K.rear)) continue;
      if (a > bestA) { best = j; bestA = a; }
    }
    if (best >= 0) { v.slot = best; v.latT = sl[best] + v.off; v.bl = (v.lat + v.latT) / 2; v.bw = v.hw + Math.abs(v.latT - v.lat) / 2; stats.lanechanges++; if (v.pull && best > 0 && best < sl.length - 1) v.pull = false; }
  };

  // ---- quadratic Bezier manoeuvres: U-turns in the soi, turning in / out at junctions -------------------------
  const startMan = (v, x0, z0, x1, z1, x2, z2, then) => {
    let len = 0, px = x0, pz = z0;
    for (let i = 1; i <= 8; i++) { const u = i / 8, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u, x = a * x0 + b * x1 + c * x2, z = a * z0 + b * z1 + c * z2; len += Math.hypot(x - px, z - pz); px = x; pz = z; }
    v.man = v.manBuf || (v.manBuf = {});
    Object.assign(v.man, { x0, z0, x1, z1, x2, z2, u: 0, len, then });
    v.st = 'man'; v.yawOff = 0; v.latV = 0;
  };
  const stepMan = (v, dt) => {
    const m = v.man;
    m.u = Math.min(1, m.u + (v.speed * dt) / m.len);
    const u = m.u, a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u;
    v.x = a * m.x0 + b * m.x1 + c * m.x2; v.z = a * m.z0 + b * m.z1 + c * m.z2;
    const tx = 2 * (1 - u) * (m.x1 - m.x0) + 2 * u * (m.x2 - m.x1), tz = 2 * (1 - u) * (m.z1 - m.z0) + 2 * u * (m.z2 - m.z1);
    v.yaw = -Math.atan2(tx, -tz);
    if (u >= 1) { v.man = null; m.then(v); }
  };

  /** The tuk-tuk (or any vehicle) straight ahead of v, in v's own frame: for vehicles that are not following a main-road lane. */
  const aheadWorld = (v, range) => {
    let gap = 1e9, sp = 0, who = null;
    const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
    if (P.on) {
      const dx = P.x - v.x, dz = P.z - v.z, f = dx * fx + dz * fz, l = dx * fz - dz * fx;
      if (f > 0 && f < range + 4 && Math.abs(l) < v.hw + PL_HW + 0.45) { gap = f - PL_HL - v.front; sp = P.vx * fx + P.vz * fz; who = plItem; }
    }
    for (let i = 0; i < api.rivals.length; i++) { // STAGE 5: and the rivals (down the soi, across a junction)
      const o = api.rivals[i]; if (!o.active || o.col.y < -1) continue;
      const dx = o.x - v.x, dz = o.z - v.z, f = dx * fx + dz * fz, l = dx * fz - dz * fx;
      if (f > 0 && f < range + 4 && Math.abs(l) < v.hw + PL_HW + 0.45) { const g = f - PL_HL - v.front; if (g < gap) { gap = g; sp = Math.max(0, o.vx * fx + o.vz * fz); who = o.item; } }
    }
    for (let i = 0; i < pool.length; i++) {
      const o = pool[i]; if (!o.active || o === v) continue;
      const dx = o.x - v.x, dz = o.z - v.z; if (dx * dx + dz * dz > (range + 8) * (range + 8)) continue;
      const f = dx * fx + dz * fz, l = dx * fz - dz * fx;
      if (f <= 0.5) continue;
      if (WB && v.st === 'man' && o.way && o.way !== v.manWay && !o.man) continue; // (turning into one side of a two-way road: the other side's traffic passes behind it)
      // the other one's size across / along v's line of travel
      const co = Math.abs(Math.cos(o.yaw - v.yaw)), si = Math.abs(Math.sin(o.yaw - v.yaw)), hl = (o.front + o.back) / 2;
      if (o.path === v.path && o.dir !== v.dir && !o.man) continue; // oncoming on a two-way road: they pass
      if (Math.abs(l) >= v.hw + co * o.hw + si * hl + 0.2) continue;
      const g = f - (co * hl + si * o.hw) - v.front;
      if (g < gap) { gap = g; sp = Math.max(0, (o.speed * (-Math.sin(o.yaw) * fx - Math.cos(o.yaw) * fz))); who = o; }
    }
    gapOut = gap; spOut = sp; whoOut = who;
  };
  /** Project a point onto the main road near sample i0 (+- range samples). -> _p { s, lat } */
  const projMain = (x, z, i0, range) => {
    let best = 1e18, bi = -1;
    const a = Math.max(0, i0 - range), b = Math.min(main.n, i0 + range);
    if (LOOP) for (let k = i0 - range; k <= i0 + range; k += 2) { const i = ((k % main.n) + main.n) % main.n, d = (main.px[i] - x) ** 2 + (main.pz[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
    else for (let i = a; i <= b; i += 2) { const d = (main.px[i] - x) ** 2 + (main.pz[i] - z) ** 2; if (d < best) { best = d; bi = i; } }
    main.project(x, z, bi, _p);
    return _p;
  };

  const release = (v) => {
    v.active = false; v.path = null; v.st = 'off'; v.y = -40; v.vis = false; v.speed = 0; v.stop = null; v.turn = null; v.man = null; v.run = null;
    v.way = null; v.go = false; v.route = null; v.jn = null; v.ind = 0; v.haz = false; v.brake = false; v.rev = false; v.still = 0; v.crashT = 0; v.pull = false; v.s0x = 0; v.ld = null; v.yawOff = 0; v.latV = 0;
  };
  const takeFree = (kinds) => {
    const k0 = Math.floor(R() * pool.length);
    for (let i = 0; i < pool.length; i++) { const v = pool[(k0 + i) % pool.length]; if (!v.active && (!kinds || kinds.includes(v.kind))) return v; }
    return null;
  };
  const wake = (v, path, s, lat, dir, st) => {
    const K = v.K;
    Object.assign(v, { active: true, path, way: wayOf(path), s, lat, latT: lat, dir, st, y: 0, cruise: rr(K.v0[0], K.v0[1]), odo: R() * 3, think: R() * 0.6, stopT: rr(6, 40), hornCd: rr(0, 2), crashCd: 0, still: 0, jam: 0, freeze: 0, revCd: 0, timer: 0 });
    v.speed = v.cruise * 0.85;
    setPose(v);
    // (the physics body jumps to it: it has moved more than 4 m)
  };
  /** Put a mover on the main road at s if there is a free slot there. */
  const NOT_BIKES = ['taxi', 'car', 'song', 'bus', 'tuk'], NOT_BUSES = ['taxi', 'car', 'song', 'tuk', 'bike'];
  // STAGE 6b, a track's own rules: stretches with a speed limit (a crowded strip), slowing for tight corners, and where the
  // buses live (from .. end: at `end` they pull in to their terminus and are put away once nobody is looking)
  const ZONES = (TD.zones || []).map((q) => ({ a: track.sOf(q.from), b: track.sOf(q.to), vmax: q.vmax }));
  const BEND = TD.bendSpeed || 0;
  const BUS = TD.busEnd ? { end: track.sOf(TD.busEnd.at), side: TD.busEnd.side || -1, from: track.sOf(TD.busFrom || { start: 0 }), n: 0 } : null;
  const limit = (s, want) => {
    for (let i = 0; i < ZONES.length; i++) { const q = ZONES[i]; if (rel(s - q.a) > 0 && rel(q.b - s) > 0) { if (q.vmax < want) want = q.vmax; } else { const d = rel(q.a - s); if (d > 0 && d < 40) { const v = q.vmax + d * 0.16; if (v < want) want = v; } } }
    if (BEND) for (let k = 0; k < 3; k++) { const c = Math.abs(main.curv(s + 4 + k * 9)); if (c > 0.008) { const v = Math.sqrt(BEND / c) + k * 1.6; if (v < want) want = v; } }
    return want;
  };
  let nBikes = 0;
  const SP_BIKE = TD.spawn.bike, SP_CAR = TD.spawn.car, SP_CAR2 = SP_CAR.slice().reverse(), BIKES_MAX = TD.bikesMax ?? 12;
  const spawnMain = (s, W = WA) => {
    let v = takeFree(null);
    if (v && v.kind === 'bike' && nBikes >= BIKES_MAX) v = takeFree(NOT_BIKES); // (some bikes are kept back for the soi and the side roads)
    if (v && v.kind === 'bus' && BUS && !(rel(s - BUS.from) > 0 && rel(BUS.end - 70 - s) > 0)) v = takeFree(NOT_BUSES); // (stage 6b: the buses keep to the avenue)
    if (!v) return false;
    if (LOOP) s = wrap(s);
    const sl = slotsOf(v), bike = v.kind === 'bike', dyn = W.dyn;
    const order = bike ? SP_BIKE.slice() : R() < 0.5 ? SP_CAR : SP_CAR2;
    if (bike && R() < 0.5) order.reverse();
    v.off = bike ? rr(-0.06, 0.06) : rr(-0.13, 0.13);
    for (const j of order) {
      const lat = sl[j] + v.off; let ok = bandFree(W.path, lat, v.hw + 0.2, s - v.back - 4, s + v.front + 30);
      for (let i = 0; ok && i < dyn.length; i++) { const it = dyn[i]; if (Math.abs(LOOP ? rel(it.s - s) : it.s - s) < 9 + (W.mir ? Math.abs(it.speed) : it.speed) * 0.7 + v.front && Math.abs(it.bl - lat) < it.bw + v.hw + 0.3) ok = false; }
      if (!ok) continue;
      wake(v, W.path, s, lat, 1, 'drive'); v.slot = j; v.bl = lat; v.bw = v.hw; if (bike) nBikes++;
      dyn.push(v);
      return true;
    }
    return false;
  };

  // ---- one driver on the main road -------------------------------------------------------------------------
  const driveMain = (v, dt) => {
    const K = v.K, sl = slotsOf(v), mg = mgOf(v), W = v.way, main = W.path, dyn = W.dyn, plItem = W.pl, END = W.END;
    v.hornCd -= dt; v.crashCd -= dt; if (v.revCd > 0) v.revCd -= dt;
    // -- things it wants to do: stop at the kerb, call at a bus stop, turn off
    if (v.st === 'drive' && !v.stop && !v.turn) {
      if (v.kind === 'bus') {
        if (BUS && !W.mir) { // the terminus: the last 90 m of the buses' road
          const d = rel(BUS.end - v.s);
          if (d > 14 && d < 90) { const sT = wrap(BUS.end - BUS.n * 13.5); if (rel(sT - v.s) > 10) { v.stop = { s: sT, side: BUS.side, dwell: 1e9, haz: false, term: true }; BUS.n++; } }
        }
        if (!v.stop) for (const b of W.busStops) if (b !== v.lastStop && rel(b.s - v.s) > 30 && rel(b.s - v.s) < 76) {
          if (bandFree(main, b.side * TD.kerbBand, v.hw + 0.3, v.s + 8, b.s + 12)) v.stop = { s: b.s, side: b.side, dwell: rr(4.5, 6.5), haz: false, bus: b }; else v.lastStop = b; // (something parked on the way in: next stop)
          break;
        }
      } else if ((v.kind === 'taxi' || v.kind === 'song') && (v.stopT -= dt) <= 0) {
        const sT = LOOP ? wrap(v.s + rr(34, 46)) : v.s + rr(34, 46), side = W.kerbSides.length === 1 ? W.kerbSides[0] : v.lat < 0 ? -1 : 1;
        if (sT < END - 40 && !nearCrossing(W, sT, 24) && !keepClear(W, sT, 'taxi') && bandFree(main, side * TD.kerbBand, v.hw + 0.3, v.s + 6, sT + 14)) v.stop = { s: sT, side, dwell: v.kind === 'taxi' ? rr(3.5, 6) : rr(2.8, 4), haz: v.kind === 'taxi', drop: R() < 0.7 };
        else v.stopT = 2.5;
      }
      if (!v.stop && v.kind !== 'bus' && v.jn !== undefined && !W.mir) {
        // turning off at the next junction? (decided once per junction, from the lane it is already in)
        for (const X of crossings) {
          if (!X.c || v.jn === X || rel(X.c.sMain - v.s) < 55 || rel(X.c.sMain - v.s) > 95) continue;
          v.jn = X;
          const left = v.lat < 0;
          if (WB && !left) continue; // (a two-way road: nobody turns right across the oncoming side)
          if (R() < 0.2 && (left ? X.left : X.right) && bandFree(main, left ? -TD.turnBand : TD.turnBand, v.hw + 0.3, v.s + 8, X.c.sMain)) v.turn = { X, dir: left ? -1 : 1 };
        }
      }
    }
    if ((v.think -= dt) <= 0 && v.st === 'drive' && Math.abs(v.latT - v.lat) < 0.5) { v.think = v.kind === 'bike' || v.kind === 'tuk' ? rr(0.25, 0.5) : rr(0.5, 0.95); consider(v, false); }

    // -- follow whatever is ahead in the band it occupies (its lane, widened to the lane it is moving into)
    const half = Math.abs(v.latT - v.lat) / 2;
    lead(v, (v.lat + v.latT) / 2, v.hw + half, mg);
    let gap = gapOut, lsp = spOut, want = v.cruise, squeeze = 99; const who = whoOut;
    if (ZONES.length || BEND) want = limit(v.s, want);
    v.ld = who;
    if (who && who.fixed && half > 0.12 && Math.abs(who.lat - v.latT) >= who.hw + v.hw + mg) {
      // pulling out round a parked car: the lane it is moving into is clear of it, so creep past its corner
      squeeze = gap;
      lead(v, v.latT, v.hw, mg); gap = gapOut; lsp = spOut;
      want = Math.min(want, 2.4 + squeeze * 0.7);
      // right up against it: back off while steering out
      if (squeeze < 1.1 && v.speed < 0.2 && v.st === 'drive' && v.crashT <= 0 && !(v.revCd > 0)) { v.st = 'reverse'; v.timer = 2.4; v.rev = true; }
    }
    let acc;
    if (v.st === 'stopped') {
      acc = -6;
      if ((v.timer -= dt) <= 0) { v.st = 'drive'; v.stop = null; v.haz = false; v.pull = true; v.stopT = rr(28, 60); v.think = 0.2; }
    } else if (v.st === 'reverse') {
      // nose against a parked car: back off a little (reversing lights), then pull out
      v.timer -= dt;
      let room = 1e9;
      for (let i = 0; i < dyn.length; i++) { const it = dyn[i], d = rel(v.s - it.s); if (d > 0 && d < 20 && it !== v && Math.abs(it.bl - v.lat) < it.bw + v.hw + 0.2) room = Math.min(room, d - v.back - it.front); }
      if (v.timer <= 0 || Math.min(gap, squeeze) > 4.5 || room < 1.6) { v.st = 'drive'; v.rev = false; v.s0x = squeeze === 99 && gap > 4 ? 3.2 : 0; v.revCd = 5; v.think = 0; acc = 0; v.speed = 0; }
      else { v.speed = -1.3; acc = 0; }
    } else {
      if (v.stop) {
        const d = rel(v.stop.s - v.s), k = v.stop.side < 0 ? 0 : sl.length - 1;
        if (d < -4 || (d < 7 && v.slot !== k) || v.still > (v.stop.term ? 9 : 4)) { if (v.stop.term) { BUS.n = Math.max(0, BUS.n - 1); v.noTerm = true; } v.stop = null; v.stopT = rr(8, 20); } // missed it / cannot get there
        else {
          if (v.slot === k || d < 16) { const g = d + K.s0 - 0.3; if (g < gap) { gap = Math.max(0.06, g); lsp = 0; } }
          if (v.slot === k) v.latT = v.stop.side * (v.kind === 'bus' ? TD.stopLat.bus : TD.stopLat.taxi);
          if (v.speed < 0.3 && d < 2.5 && Math.abs(v.lat - v.latT) < 0.5) {
            v.st = 'stopped'; v.timer = v.stop.dwell; v.haz = v.stop.haz; stats.stops++;
            if (v.stop.bus) v.lastStop = v.stop.bus;
            if (v.stop.drop || v.stop.bus) { // someone gets out and walks into a shop (or two off the bus)
              const side = v.stop.side;
              for (let n = v.stop.bus ? 2 : 1, i = 0; i < n; i++) { const ss = v.s + (v.stop.bus ? -2.5 + i * 3 : 0.4), a = main.w(side * (v.lat * side + v.hw + 0.5), ss), b = main.w(side * (main.wallAt(ss) - 0.4), ss + rr(-3, 3)); walk(a[0], a[1], b[0], b[1], 0.8 + i * 0.7, 0, 0.8); }
            }
          }
        }
      }
      if (v.turn && v.still > 3) v.turn = null; // boxed in: forget the turn
      if (v.turn) { // slow for the corner; the turn starts at the line of the lane it will take
        const X = v.turn.X, c = X.c, sLine = c.sMain - -v.turn.dir * c.halfRoad / 2, d = rel(sLine - 9 - v.s), kerb = v.slot === (v.turn.dir < 0 ? 0 : sl.length - 1);
        if (kerb) want = Math.min(want, 4.6 + Math.max(0, d) * 0.3);
        if (d <= 0 && !(kerb && Math.abs(v.lat - v.latT) < 0.7)) v.turn = null; // did not make it across to the kerb lane: carry straight on
        else if (d <= 0) {
          const latC = -v.turn.dir * c.halfRoad / 2, a = main.w(v.lat, v.s), b = main.w(v.lat, sLine), sC = X.sX + v.turn.dir * 9, e = c.w(latC, sC), dir = v.turn.dir;
          stats.turns++;
          v.manWay = W;
          startMan(v, a[0], a[1], b[0], b[1], e[0], e[1], (w) => { w.path = c; w.way = null; w.s = sC; w.lat = w.latT = latC; w.dir = dir; w.st = 'leave'; w.turn = null; w.ind = 0; w.cruise = Math.min(w.cruise, 7.5); });
          return;
        }
      }
      acc = idm(v, gap, lsp, want);
      if (squeeze < 0.9) acc = Math.min(acc, -5);
      // -- the tuk-tuk in the way
      if (who === plItem) {
        v.plT += dt;
        if (v.hornCd <= 0 && v.crashT <= 0) {
          if (acc < -3.2 && v.speed > 3.5 && gap < 2.5 + v.speed * 0.9 && v.plT < 1.5) { horn(v); v.hornCd = rr(2.5, 4.5); consider(v, true); v.think = 0.6; }   // cut up: beep, brake, swerve
          else if (v.speed < 0.6 && gap < 5 && v.plT > 2.5) { horn(v, R() < 0.3); v.hornCd = rr(3.5, 7); consider(v, true); }               // sat in the way: impatient
        }
      } else v.plT = 0;
      if (v.crashT > 0) { v.crashT -= dt; acc = -8; if (v.crashT <= 0) { v.haz = false; v.crashCd = 3; v.think = 0.3; } }
      // -- stuck nose-in behind something that will never move: reverse out
      if (v.speed < 0.15 && v.st === 'drive') {
        v.still += dt;
        v.why = who ? (who.wall ? 'signal' : who.player ? 'player' : who.fixed ? 'parked' : who.cross ? 'cross' : 'queue') : 'none';
        if (who && who.fixed && gap < 3 && v.still > 2.2 && v.s0x === 0 && v.crashT <= 0 && !(v.revCd > 0)) { v.st = 'reverse'; v.timer = 2.6; v.rev = true; }
      } else if (v.speed > 0.6) { v.still = 0; if (v.s0x > 0 && Math.abs(v.lat - v.latT) < 0.2 && gap > 8) v.s0x = 0; }
    }
    v.acc = acc;
    if (v.speed > 3.5) v.jam = 0; else v.jam += dt; // how long it has been crawling or stopped
    if (v.st !== 'reverse') { v.speed += acc * dt; if (v.speed < 0) v.speed = 0; }
    // brake lights (held a moment so they do not flutter), indicators
    if (acc < -0.9 || (v.speed < 0.3 && v.st !== 'reverse')) v.brakeT = 0.3; else v.brakeT -= dt;
    v.brake = v.brakeT > 0;
    const dl = v.latT - v.lat;
    v.ind = v.haz ? 0 : Math.abs(dl) > 0.3 ? (dl > 0 ? 1 : -1) : v.turn ? v.turn.dir : v.stop && v.stop.s - v.s < 40 ? v.stop.side : v.pull && v.st === 'drive' ? (v.lat < 0 ? 1 : -1) : 0;
    // sideways: no faster than its speed allows (a car cannot slide into the next lane standing still)
    const rate = Math.min(K.latV, (squeeze < 99 ? 0.55 : 0.32) * Math.abs(v.speed) + (v.kind === 'bike' ? 0.7 : 0.12)), lv = clamp(dl * 2.4, -rate, rate);
    if (v.freeze > 0) { v.freeze -= dt; v.latV = 0; } else v.latV += (lv - v.latV) * Math.min(1, dt * 6);
    v.lat += v.latV * dt;
    v.yawOff += (Math.atan2(v.latV, Math.max(Math.abs(v.speed), 3.5)) * Math.min(1, 4.6 / (v.front + v.back)) - v.yawOff) * Math.min(1, dt * 8); // (a long bus swings its nose less)
    const ds = v.speed * dt;
    v.s += ds; v.odo += ds;
    if (LOOP) { if (v.s >= LEN) v.s -= LEN; else if (v.s < 0) v.s += LEN; }
    setPose(v);
  };

  // ---- a driver on a side road (Soi Texas, a crossing road) ------------------------------------------------
  const sideDodge = (v) => {
    const p = v.path, base = -v.dir * (p.kind === 'soi' ? 0.95 : p.halfRoad / 2), lim = p.halfRoad - v.hw - 0.25;
    const a = v.dir > 0 ? v.s - 1 : v.s - 10 - v.speed, b = v.dir > 0 ? v.s + 10 + v.speed : v.s + 1;
    for (const o of [0, 0.45, -0.7, -1.4, -2.1]) { // (o > 0 = towards the middle; never over it: the other half is for whoever comes the other way)
      const c = clamp(base + v.dir * o, -lim, lim);
      if (bandFree(p, c, v.hw + 0.12, a, b)) { v.latT = c; return; }
    }
    v.latT = base;
  };
  const driveSide = (v, dt) => {
    const K = v.K, p = v.path, X = v.route ? v.route.X : null;
    v.hornCd -= dt; v.crashCd -= dt;
    if ((v.think -= dt) <= 0) { v.think = 0.3; sideDodge(v); }
    aheadWorld(v, 22);
    let gap = gapOut, lsp = spOut; const who = whoOut;
    v.ld = who;
    let want = v.cruise;
    // people wandering across the soi
    if (p.kind === 'soi') for (const pd of peds) {
      if (!pd.active || pd.path !== p || pd.wait > 0) continue;
      const d = (pd.it.s - v.s) * v.dir;
      if (d > 0 && d < 30 && Math.abs(pd.it.lat - v.lat) < pd.it.hw + v.hw) { const g = d - 0.9 - v.front; if (g < gap) { gap = g; lsp = 0; } }
    }
    if (v.st === 'soi') {
      // the ends of the soi: slow, swing round and come back
      const dEnd = v.dir > 0 ? p.len - 20 - v.s : v.s - 20;
      want = Math.min(want, 2.6 + Math.max(0, dEnd) * 0.4);
      if (dEnd <= 0 && P.on && (P.x - v.x) ** 2 + (P.z - v.z) ** 2 < 49) want = 0; // the tuk-tuk is right here: wait before swinging round
      else if (dEnd <= 0) {
        const nl = -v.lat, a = p.w(v.lat, v.s), m = p.w(0, v.s + v.dir * 3.4), b = p.w(nl, v.s), s1 = v.s, nd = -v.dir;
        startMan(v, a[0], a[1], m[0] * 2 - (a[0] + b[0]) / 2, m[1] * 2 - (a[1] + b[1]) / 2, b[0], b[1], (w) => { w.s = s1; w.lat = w.latT = nl; w.dir = nd; w.st = 'soi'; });
        return;
      }
    } else if (v.st === 'cross') {
      // up to the stop line; over (or round the corner) when Yaowarat is held and the box is empty
      const stopS = X.sX - v.dir * (main.halfRoad + 1.6), d = (stopS - v.s) * v.dir - v.front;
      if (!v.go) {
        if (d < 1.2 && X.red && X.tr > 1.3 && X.tr < 16 && (X.goDir === 0 || X.goDir === v.dir) && boxClear(X)) { v.go = true; X.busy = 3; X.goDir = v.dir; } // (one approach at a time)
        else if (d < gap) { gap = Math.max(0.06, d + K.s0); lsp = 0; v.why = 'signal'; }
      }
      if (v.go) {
        want = Math.min(want, 6.5);
        if (v.route.turn && d <= 0.3) {
          const lane = v.dir > 0 ? LANES[1] : LANES[2], sLine = X.c.sMain - v.lat, a = [v.x, v.z], b = main.w(lane, sLine), e = main.w(lane, sLine + 10);
          stats.turns++; v.ind = v.dir > 0 ? -1 : 1; v.manWay = WA;
          const nearest = (sl) => { let k = 0; for (let i = 1; i < sl.length; i++) if (Math.abs(sl[i] - lane) < Math.abs(sl[k] - lane)) k = i; return k; };
          startMan(v, a[0], a[1], b[0], b[1], e[0], e[1], (w) => { w.path = main; w.way = WA; w.s = sLine + 10; w.lat = w.latT = lane; w.dir = 1; w.slot = nearest(slotsOf(w)); w.off = 0; w.bl = lane; w.bw = w.hw; w.st = 'drive'; w.route = null; w.go = false; w.ind = 0; w.jn = X; w.cruise = rr(K.v0[0], K.v0[1]); });
          return;
        }
        if ((v.s - X.sX) * v.dir > main.halfRoad + 2) { v.st = 'leave'; v.go = false; }
      }
    }
    if (v.st === 'leave' && (v.dir > 0 ? v.s > p.len - 7 : v.s < 7)) { release(v); return; }
    let acc = idm(v, gap, lsp, want);
    if (who === plItem && v.hornCd <= 0 && v.crashT <= 0 && ((acc < -3 && v.speed > 2.5) || (v.speed < 0.5 && gap < 4 && (v.plT += dt) > 2))) { horn(v); v.hornCd = rr(3, 6); v.plT = 0; }
    if (v.crashT > 0) { v.crashT -= dt; acc = -8; if (v.crashT <= 0) { v.haz = false; v.crashCd = 3; } }
    v.acc = acc;
    v.speed = Math.max(0, v.speed + acc * dt);
    if (v.speed < 0.15) { v.still += dt; if (v.why !== 'signal' || v.go) v.why = who === plItem ? 'player' : who ? 'queue' : 'none'; } else { v.still = 0; v.why = ''; }
    if (acc < -0.9 || v.speed < 0.3) v.brakeT = 0.3; else v.brakeT -= dt;
    v.brake = v.brakeT > 0;
    if (v.st === 'cross') v.ind = v.route.turn ? (v.dir > 0 ? -1 : 1) : 0; else if (!v.haz) v.ind = 0;
    const dl = v.latT - v.lat, rate = Math.min(K.latV, 0.4 * v.speed + 0.1), lv = clamp(dl * 2.4, -rate, rate);
    v.latV += (lv - v.latV) * Math.min(1, dt * 6);
    v.lat += v.latV * dt;
    v.yawOff += (Math.atan2(v.latV * v.dir, Math.max(v.speed, 3)) - v.yawOff) * Math.min(1, dt * 8);
    const ds = v.speed * dt;
    v.s += ds * v.dir; v.odo += ds;
    setPose(v);
  };
  /** Nothing of Yaowarat's in (or about to be in) the junction box? */
  const boxClear = (X) => {
    for (let i = 0; i < dyn.length; i++) {
      const it = dyn[i];
      if (it.wall || it.cross) continue;
      if (it.player) { if (it.s > X.wall.s - Math.max(6, it.speed * 1.3) && it.s < X.box1 && Math.abs(it.speed) > 1.5) return false; continue; }
      if (it.s + it.front > X.box0 - (it.run === X.wall ? it.speed * 2 + 4 : 0) && it.s - it.back < X.box1) return false;
    }
    if (WB) { // the oncoming side, in its own metres: the box is LEN - box1 .. LEN - box0
      const b0 = LEN - X.box1, b1 = LEN - X.box0, d = WB.dyn;
      for (let i = 0; i < d.length; i++) {
        const it = d[i];
        if (it.wall || it.cross) continue;
        if (it.player) { if (it.s > b0 - Math.max(6, Math.abs(it.speed) * 1.3) && it.s < b1 && Math.abs(it.speed) > 1.5) return false; continue; }
        if (it.s + it.front > b0 - (it.run === X.wallB ? it.speed * 2 + 4 : 0) && it.s - it.back < b1) return false;
      }
    }
    return true;
  };

  // ---- phases --------------------------------------------------------------------------------------------
  const CROSS_KINDS = ['bike', 'bike', 'bike', 'taxi', 'car', 'tuk', 'bike', 'taxi'];
  const updateCrossings = (dt) => {
    for (const X of crossings) {
      X.t += dt;
      const near = Math.abs(rel(focus - X.zs)) < 270;
      if (X.busy > 0) X.busy -= dt;
      if (!X.red) {
        // traffic for the crossing road sets off so that it is waiting at the line when Yaowarat is held
        if (X.c && near && !X.spawned && X.t > X.cycle - 15) {
          X.spawned = true;
          for (const dir of [1, -1]) {
            if (dir > 0 ? !X.left : !X.right) continue;
            for (let n = X.heavy ? 2 + Math.floor(R() * 3) : R() < 0.25 ? 0 : R() < 0.55 ? 1 : 2, i = 0; i < n; i++) {
              const v = takeFree([CROSS_KINDS[Math.floor(R() * CROSS_KINDS.length)]]); if (!v) break;
              const c = X.c, s = dir > 0 ? 7 + i * 9 : c.len - 7 - i * 9;
              wake(v, c, s, -dir * c.halfRoad / 2, dir, 'cross');
              v.cruise = Math.min(v.cruise, rr(6, 8)); v.speed = 3; v.off = 0;
              v.route = { X, turn: (dir > 0 ? !X.right : !X.left) || R() < (X.heavy ? 0.25 : 0.45) }; v.go = false; v.why = '';
            }
          }
        }
        if (X.t >= X.cycle) {
          X.red = true; X.tr = 0; X.pedsOut = false; X.spawned = false;
          // a driver too close to stop comfortably goes through (and the cross traffic waits for it)
          for (const v of pool) if (v.active && v.way) { const w = v.way.mir ? X.wallB : X.wall, d = rel(w.s - v.s) - v.front; v.run = d > -8 && d < (v.speed * v.speed) / 9 ? w : v.run === w ? null : v.run; }
        }
      } else {
        X.tr += dt;
        if (!X.pedsOut && X.tr > 0.25) {
          X.pedsOut = true;
          if (near) for (let n = 2 + Math.floor(R() * 3), i = 0; i < n; i++) {
            const side = R() < 0.5 ? -1 : 1, o = rr(-1.4, 1.4), a = main.w(side * (main.wallAt(X.zs) - 0.5), X.zs + o), b = main.w(-side * (main.wallAt(X.zs) - 0.5), X.zs + o + rr(-0.5, 0.5));
            walk(a[0], a[1], b[0], b[1], rr(0, 1.3), main.sidewalk - 0.5, main.sidewalk - 0.5 + main.halfAt(X.zs) * 2, X);
          }
        }
        let busy = false, waiting = false;
        if (X.c) for (const v of pool) if (v.active) {
          if ((v.route && v.route.X === X && v.go) || (v.man && v.jn === X)) busy = true;
          else if (v.route && v.route.X === X && v.st === 'cross' && Math.abs(v.s - X.sX) < 26) waiting = true;
        }
        if (!busy) X.goDir = 0; // the box is empty: the other approach may go
        if (waiting && X.tr < 16) busy = true; // (the rest of the queue gets its turn)
        busy = busy || pedsOnRoad(X) || X.busy > 0;
        if ((X.tr > (X.heavy ? 11 : 7.6) && !busy) || X.tr > 23) { X.red = false; X.t = 0; for (const v of pool) if (v.run === X.wall || (WB && v.run === X.wallB)) v.run = null; }
      }
    }
  };
  const updateSoi = (dt, pl, Q) => {
    const soi = Q.path, soiOn = Q.on, ms = pl.ms, want = ms !== null && ms > Q.q.sIn - 170 && ms < Q.q.sOut + 170;
    if (want && !soiOn) {
      for (let i = 0; i < (TD.soiBikes ?? 4); i++) {
        const v = takeFree(['bike']); if (!v) break;
        const dir = i === 2 ? -1 : 1;
        wake(v, soi, 40 + i * (soi.len - 80) / 3.4 + rr(0, 20), -dir * 0.95, dir, 'soi');
        v.cruise = rr(3.2, 5.2); v.speed = v.cruise; v.off = 0;
      }
      Q.on = true;
    } else if (!want && soiOn) { for (const v of pool) if (v.active && v.path === soi) release(v); Q.on = false; }
    // someone crosses the lane now and then, ahead of the tuk-tuk if it is in there
    if (want && TD.soiPeds !== false && (Q.pedT -= dt) <= 0) {
      Q.pedT = rr(2.2, 5);
      const inSoi = pl.path === soi, s = clamp(inSoi ? pl.s + rr(22, 60) : rr(30, soi.len - 30), 26, soi.len - 26), side = R() < 0.5 ? -1 : 1;
      if (!track.inCorridor(...soi.w(0, s), { except: soi, margin: 3 })) {
        const a = soi.w(side * (soi.wall - 0.3), s), b = soi.w(-side * (soi.wall - 0.3), s + rr(-3, 3));
        const p = walk(a[0], a[1], b[0], b[1], 0, soi.sidewalk - 0.3, soi.sidewalk - 0.3 + soi.halfRoad * 2);
        if (p) { p.path = soi; p.it.s = s; p.side = -side; }
      }
    }
    for (const p of peds) if (p.active && p.path === soi) { // where the walker is across the lane, and a little ahead of it
      const lat = -p.side * (soi.wall - 0.3) + p.side * p.d;
      p.it.lat = lat + p.side * 0.9; p.it.hw = p.d > p.r0 - 1.5 && p.d < p.r1 ? 1.2 : -9;
    }
  };

  // ---- the frame -----------------------------------------------------------------------------------------
  // STAGE 4: the drivers run in the SAME fixed 60 Hz steps as the physics (physics.js calls step() before each of its own),
  // and what is drawn is the blend of the last two steps, exactly like the tuk-tuk. On a 90 Hz phone the kinematic bodies
  // used to be sampled at uneven moments (0, 1 or 2 frames of movement per physics step): now body and picture agree.
  let plRef = null, stepMs = 0;
  const step = (dt, pl = plRef) => {
    const t0 = performance.now();
    for (let i = 0; i < pool.length; i++) { const v = pool[i]; v.px = v.x; v.pz = v.z; v.pyaw = v.yaw; }
    time += dt; quiet -= dt;
    // the tuk-tuk: where it is, and where along Yaowarat (also when it is on another road inside Yaowarat's corridor)
    P.on = !!(pl && pl.active) && !api.blind; /* (api.blind: the test rig's way of making every driver ignore the tuk-tuk) */ P.x = pl ? pl.x : 0; P.z = pl ? pl.z : 0; P.vx = pl ? pl.vx : 0; P.vz = pl ? pl.vz : 0; P.h = pl ? pl.heading : 0;
    plItem.on = false; if (WB) WB.pl.on = false;
    if (pl) {
      if (pl.ms !== null && pl.ms !== undefined) focus = pl.ms;
      if (P.on) {
        let s, lat, ok = false;
        if (pl.path === main) { s = pl.s; lat = pl.lat; ok = pl.inside; lastMainI = Math.round(s / main.ds); }
        else if (pl.path.kind !== 'soi' || pl.s < 26 || pl.s > pl.path.len - 26) {
          let r = projMain(P.x, P.z, lastMainI, 16);
          if (r.d > 12) { let bi = 0, bd = 1e18; for (let i = 0; i <= main.n; i += 6) { const d = (main.px[i] - P.x) ** 2 + (main.pz[i] - P.z) ** 2; if (d < bd) { bd = d; bi = i; } } r = projMain(P.x, P.z, bi, 6); }
          s = r.s; lat = r.lat; ok = Math.abs(lat) < main.halfRoad + 1.2 && r.over < 0.5; if (r.d < 12) lastMainI = Math.round(s / main.ds);
        }
        if (ok) {
          const o = main.at(s, _o), fx = Math.sin(o.h), fz = -Math.cos(o.h), dh = Math.abs(Math.sin(P.h - o.h));
          plItem.on = !WB || lat < PL_HW + 0.3; plItem.s = s; plItem.lat = lat; plItem.speed = P.vx * fx + P.vz * fz;
          plItem.bl = lat; plItem.hw = plItem.bw = PL_HW + dh * 0.9; plItem.back = plItem.front = PL_HL - dh * 0.9;
          if (WB && lat > -PL_HW - 0.3) { // on (or half on) the oncoming side: over there the tuk-tuk is something coming the wrong way
            const q = WB.pl; q.on = true; q.s = LEN - s; q.lat = q.bl = -lat; q.speed = -plItem.speed; q.hw = q.bw = plItem.hw; q.back = q.front = plItem.back;
          }
        }
      }
    }
    // items on Yaowarat this frame
    dyn.length = 0;
    let nMain = 0, nAhead = 0;
    nBikes = 0;
    if (WB) { WB.dyn.length = 0; WB.n = 0; WB.focus = LEN - focus; }
    for (let i = 0; i < pool.length; i++) {
      const v = pool[i]; if (!v.active) continue;
      if (v.way === WB && WB && !v.man) {
        // the oncoming side: it comes out of the haze ahead of the tuk-tuk and is put away once it is well behind the camera
        if ((v.s > END && (!v.vis || v.d2 > 160 * 160)) || v.s > WB.focus + DENSITY.dropBehind || v.s < WB.focus - DENSITY.dropAhead) { release(v); continue; }
        v.bl = (v.lat + v.latT) / 2; v.bw = v.hw + Math.abs(v.latT - v.lat) / 2;
        WB.dyn.push(v); WB.n++; if (v.kind === 'bike') nBikes++;
      } else if (v.path === main && !v.man) {
        // (stage 4: at the far end of the road nothing vanishes in plain sight: it queues at the end wall and goes once it is out of view)
        if (LOOP) {
          const dd = rel(v.s - focus);
          if (dd > DENSITY.dropAhead || dd < -DENSITY.dropBehind) { release(v); continue; }
          // (the buses' terminus: one that has pulled in, or has gone past it, is put away when nobody is looking)
          if (BUS && v.kind === 'bus' && (!v.vis || v.d2 > 130 * 130) && ((v.st === 'stopped' && v.stop && v.stop.term) || (rel(v.s - BUS.end) > 6 && rel(v.s - BUS.end) < 420))) { release(v); continue; }
          if (dd > 0) nAhead++;
        } else {
        if ((v.s > END && (!v.vis || v.d2 > 160 * 160)) || v.s > focus + DENSITY.dropAhead || v.s < focus - DENSITY.dropBehind) { release(v); continue; }
        if (v.s > focus) nAhead++;
        }
        v.bl = (v.lat + v.latT) / 2; v.bw = v.hw + Math.abs(v.latT - v.lat) / 2; // the band it takes up: its lane and the one it is moving into
        dyn.push(v); nMain++; if (v.kind === 'bike') nBikes++;
      } else if (v.path.kind !== 'soi') {
        // on a crossing road or mid-turn: something across Yaowarat's lanes while it is inside the corridor
        const X = v.route ? v.route.X : v.jn;
        if (X && X.c) {
          if (Math.abs(rel(focus - X.c.sMain)) > 340 && !v.man) { release(v); continue; }
          const r = projMain(v.x, v.z, Math.round(X.c.sMain / main.ds), 24);
          if (Math.abs(r.lat) < main.halfRoad + 2.2) {
            const a = v.yaw + main.at(r.s, _o).h, ca = Math.abs(Math.cos(a)), sa = Math.abs(Math.sin(a)), hl = (v.front + v.back) / 2, m = v.mi;
            m.s = r.s; m.lat = m.bl = r.lat; m.hw = m.bw = ca * v.hw + sa * hl; m.back = m.front = sa * v.hw + ca * hl + 0.6; m.speed = 0;
            if (!WB || m.lat - m.hw < 0) dyn.push(m);
            if (WB && m.lat + m.hw > 0) { const m2 = v.mi2 || (v.mi2 = { cross: true }); m2.s = LEN - m.s; m2.lat = m2.bl = -m.lat; m2.hw = m2.bw = m.hw; m2.back = m2.front = m.back; m2.speed = 0; WB.dyn.push(m2); }
          }
        } else if (v.st === 'leave' && Math.abs(rel(focus - (v.jn && v.jn.c ? v.jn.c.sMain : focus))) > 340) { release(v); continue; }
      }
    }
    if (plItem.on) dyn.push(plItem);
    for (let i = 0; i < api.rivals.length; i++) { const it = api.rivals[i].item; if (it.on) dyn.push(it); } // STAGE 5: the rival racers, seen exactly as the player is
    updateCrossings(dt);
    for (const X of crossings) if (X.red) dyn.push(X.wall);
    if (!LOOP) dyn.push(WA.endWall);
    if (BUS) { BUS.n = 0; for (let i = 0; i < pool.length; i++) { const v = pool[i]; if (v.active && v.stop && v.stop.term) BUS.n++; } }
    if (WB) {
      if (WB.pl.on) WB.dyn.push(WB.pl);
      for (const X of crossings) if (X.red) WB.dyn.push(X.wallB);
      WB.dyn.push(WB.endWall);
    }
    if (pl) for (const Q of sois) updateSoi(dt, pl, Q);
    // spawn: keep the road around the tuk-tuk busy (new ones appear beyond the haze ahead, or well behind the camera)
    if ((spawnCd -= dt) <= 0 && nMain < DENSITY.main) {
      spawnCd = 0.12;
      const lo = 8, hi = END - 25, wantB = Math.round(DENSITY.main * (1 - DENSITY.ahead)), nBehind = nMain - nAhead;
      let sB = focus - DENSITY.behind - R() * 30, sA = focus + DENSITY.far + R() * 40;
      for (const X of crossings) { // never in a junction or on a zebra: further back / further on
        const a0 = X.wall.s - 14, a1 = (X.c ? X.box1 : X.zs) + 8;
        if (LOOP) { if (rel(sB - a0) > 0 && rel(sB - a1) < 0) sB = a0 - R() * 8; if (rel(sA - a0) > 0 && rel(sA - a1) < 0) sA = a1 + R() * 8; continue; }
        if (sB > a0 && sB < a1) sB = a0 - R() * 8;
        if (sA > a0 && sA < a1) sA = a1 + R() * 8;
      }
      if (!LOOP && sB < lo && focus - lo > 38) sB = lo + R() * 4;
      const okB = LOOP ? quiet <= 0 : quiet <= 0 && sB >= lo && sB > focus - DENSITY.dropBehind + 6, okA = LOOP || sA <= hi;
      if (okB && (nBehind < wantB || !okA)) spawnMain(sB);
      else if (okA && (nAhead < DENSITY.main - wantB || !okB)) spawnMain(sA);
    }
    // the oncoming side: new ones appear in the haze ahead of the tuk-tuk (far "behind" them, in their own metres)
    if (WB && (WB.spawnCd -= dt) <= 0 && WB.n < WB.want) {
      WB.spawnCd = 0.15;
      let s = WB.focus - DENSITY.far - R() * 40;
      for (const q of WB.cr) if (s > q.wall.s - 14 && s < q.hi + 8) s = q.wall.s - 14 - R() * 8;
      if (s >= 8) spawnMain(s, WB);
    }
    // drive
    let nSoi = 0, nCross = 0, maxStill = 0;
    for (let i = 0; i < pool.length; i++) {
      const v = pool[i]; if (!v.active) continue;
      if (v.st === 'man') {
        aheadWorld(v, 8);
        const acc = idm(v, gapOut, spOut, 4.6);
        v.speed = v.freeze > 0 ? 0 : clamp(v.speed + acc * dt, gapOut < 0.4 ? 0 : 0.8, 6); v.odo += v.speed * dt; v.brake = acc < -0.9;
        if (v.freeze > 0) v.freeze -= dt; // (touching the tuk-tuk: hold still, do not swing through it)
        stepMan(v, dt);
      } else if (v.way) driveMain(v, dt);
      else { const soi = v.path.kind === 'soi'; driveSide(v, dt); if (soi) nSoi++; else nCross++; }
      if (v.still > maxStill && v.why !== 'signal' && v.why !== 'player') maxStill = v.still;
    }
    // bumped by the tuk-tuk: stop, hazards on, a long horn; then carry on
    if (P.on) for (let i = 0; i < pool.length; i++) {
      const v = pool[i]; if (!v.active) continue;
      const dx = P.x - v.x, dz = P.z - v.z; if (dx * dx + dz * dz > 64) continue;
      const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw), f = dx * fx + dz * fz, l = dx * fz - dz * fx;
      const dh = Math.abs(Math.sin(P.h + v.yaw));
      if (Math.abs(l) < v.hw + PL_HW + dh * 0.9 + 0.14 && f < v.front + PL_HL - dh * 0.9 + 0.16 && f > -(v.back + PL_HL - dh * 0.9 + 0.16)) {
        const rvx = P.vx - fx * v.speed, rvz = P.vz - fz * v.speed;
        if (v.crashCd <= 0 && v.crashT <= 0 && rvx * rvx + rvz * rvz > 5 && v.st !== 'stopped') { v.crashT = rr(2, 3); v.haz = true; stats.crashes++; horn(v, true); v.hornCd = 4; }
        // touching: it shoves the tuk-tuk along, it does not bulldoze it (and it stops moving sideways into it)
        if (f > v.front * 0.3 && v.st !== 'reverse') { const cap = Math.max(0, P.vx * fx + P.vz * fz) + 1.2; if (v.speed > cap) v.speed = Math.max(cap, v.speed - 45 * dt); }
        if (v.latV * l < 0 || v.st === 'man') v.freeze = 0.4;
      }
    }
    stats.main = nMain; stats.soi = nSoi; stats.cross = nCross; stats.maxStill = maxStill;
    stepMs += performance.now() - t0;
  };
  /** Once per drawn frame. alpha = how far between the last two steps this frame is (left out: one step of dt, as before stage 4). */
  const update = (dt, pl, cam, range = DENSITY.view, alpha) => {
    const t0 = performance.now();
    plRef = pl; blinkT += dt;
    if (alpha === undefined) { step(dt, pl); alpha = 1; }
    updatePeds(dt);
    // who is drawn
    const r2 = range * range;
    let nAct = 0, cx = 0, cz = 0, fx = 0, fz = -1;
    if (cam) { cam.getWorldDirection(pv); cx = cam.position.x; cz = cam.position.z; const l = Math.hypot(pv.x, pv.z) || 1; fx = pv.x / l; fz = pv.z / l; }
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (!v.active) { v.vis = false; continue; }
      if (!v.fixed) nAct++;
      if (cam) { const dx = v.x - cx, dz = v.z - cz; v.d2 = dx * dx + dz * dz; v.vis = v.d2 < r2 && dx * fx + dz * fz > -9; } else { v.vis = true; v.d2 = 0; } // near enough, and not behind the camera
    }
    stats.active = nAct;
    let np = 0; for (const p of peds) if (p.active) np++;
    stats.peds = np;
    const t1 = performance.now();
    // draw the blend of the last two steps (a vehicle that was just put somewhere else is not blended), then put the real poses back
    if (alpha < 1) for (let i = 0; i < pool.length; i++) {
      const v = pool[i]; v.sx = v.x; v.sz = v.z; v.syaw = v.yaw;
      if (!v.vis || v.px === undefined) continue;
      const dx = v.x - v.px, dz = v.z - v.pz;
      if (dx * dx + dz * dz > 4) continue;
      let dy = v.yaw - v.pyaw; if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2;
      v.x = v.px + dx * alpha; v.z = v.pz + dz * alpha; v.yaw = v.pyaw + dy * alpha;
    }
    draw();
    if (alpha < 1) for (let i = 0; i < pool.length; i++) { const v = pool[i]; v.x = v.sx; v.z = v.sz; v.yaw = v.syaw; }
    stats.lights = nLights;
    const t2 = performance.now();
    const cost = stepMs + (t1 - t0); stepMs = 0;
    api.ms += (cost - api.ms) * 0.05; api.msDraw += ((t2 - t1) - api.msDraw) * 0.05;
    if (cost > api.msMax) api.msMax = cost;
  };

  /** Everything back to the start (race again / free drive): the start is clear, the traffic is already flowing. */
  const reset = (mode = 'race', s0 = S0) => {
    for (const v of pool) release(v);
    for (const p of peds) p.active = false;
    for (const X of crossings) { X.red = false; X.spawned = false; X.busy = 0; X.t = (X.t % X.cycle) * 0.6; }
    quiet = mode === 'race' ? 9 : 0;
    DENSITY.main = mode === 'race' ? DENSITY.race : DENSITY.free;
    for (const Q of sois) Q.on = false;
    focus = s0; dyn.length = 0; nBikes = 0; plItem.on = false; spawnCd = 0; lastMainI = Math.round(s0 / main.ds);
    const a = mode === 'race' ? s0 + 62 : s0 - 80, b = s0 + 255;
    for (let tries = 0, n = 0; tries < 260 && n < DENSITY.main; tries++) {
      const s = a + R() * (b - a);
      if (LOOP ? (s > s0 - 28 && s < s0 + 50) : s < 8 || s > END - 25 || (s > s0 - 28 && s < s0 + 50)) continue;
      if (LOOP && crossings.some((X) => rel(s - (X.wall.s - 14)) > 0 && rel(s - ((X.c ? X.box1 : X.zs) + 8)) < 0)) continue;
      if (spawnMain(s)) n++;
    }
    if (WB) { // the oncoming side: already flowing towards the start line (and, in free drive, a little way past it)
      WB.dyn.length = 0; WB.pl.on = false; WB.spawnCd = 0; WB.focus = LEN - s0; WB.want = mode === 'race' ? DB.race : DB.free;
      const lo = WB.focus - 255, hi = WB.focus + (mode === 'race' ? 20 : 70);
      for (let tries = 0, n = 0; tries < 200 && n < WB.want; tries++) {
        const s = lo + R() * (hi - lo);
        if (s < 8 || s > END - 25) continue;
        if (spawnMain(s, WB)) n++;
      }
    }
    for (const v of list) { v.vis = v.active; v.d2 = 0; v.px = v.x; v.pz = v.z; v.pyaw = v.yaw; }
    updatePeds(0); draw();
  };

  /** Why is this vehicle standing still? Follows the queue to its head. (test rig) */
  const rootWhy = (v) => {
    for (let k = 0; k < 16; k++) {
      if (v.st === 'stopped') return 'dwell';
      if (v.st === 'cross' && !v.go) return 'signal';
      if (v.crashT > 0) return 'crash';
      const l = v.ld;
      if (!l) return v.why || 'none';
      if (l.wall) return 'signal'; if (l.player) return 'player'; if (l.fixed) return 'parked'; if (l.cross) return 'cross'; if (l.ped) return 'ped';
      if (!l.K || l.speed > 0.4) return 'queue-moving';
      v = l;
    }
    return 'loop';
  };
  const api = {
    rootWhy, list, pool, wheelMesh, lightMesh, group, stats, crossings, busStops, peds, statics, KIND, DENSITY, ms: 0, msDraw: 0, msMax: 0, blind: false, ways, WA, WB,
    update, step, reset,
    /** Leaving this track: the fleet out of the scene, its buffers freed. */
    dispose() {
      scene.remove(group);
      for (const v of list) if (v.tuk) { scene.remove(v.tuk); v.tuk.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
      group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && o.material.userData.own) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
      for (const k in models) { const m = models[k]; for (const g of [m.geometry, m.glow, m.glass]) if (g && g.dispose) g.dispose(); }
    },
    rivals: [], // STAGE 5: main.js hands over rivals.list
    get dyn() { return dyn; }, get focus() { return focus; },
  };
  reset('race');
  return api;
}
