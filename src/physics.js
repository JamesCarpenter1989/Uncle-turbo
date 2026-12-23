// physics.js — the Rapier world. Colliders made per chunk of the route as the tuk-tuk nears them (stage 2), the tuk-tuk,
// kinematic traffic, scatterable props.
// No three.js / DOM in here (RAPIER and plain data are passed in) so it also runs headless in node.
//
//   const phys = createPhysics(RAPIER, { chunks, props, traffic, start, roadHeading, recoverSpot });
//   phys.update(dt, input)      fixed 60 Hz steps + interpolation (ctrl.pose, phys.props[i].pose)
//   phys.ctrl                   the TukTukController (controller.js)
//   phys.reset(x, z, heading)   race again: tuk-tuk back at the start, props back in place
//   phys.ms                     average physics cost per rendered frame (ms)
//   phys.dispose()              frees every WASM object
import { TukTukController, GROUPS, TUNE } from './controller.js';

export const STEP = 1 / 60;

/** Scatterable prop types: collider + mass. Geometry lives in props.js; origin = centre of the base. */
export const PROP_TYPES = {
  stool: { shape: 'cyl', r: 0.15, hh: 0.225, mass: 1.4, friction: 0.5, restitution: 0.35 },
  table: { shape: 'box', hx: 0.43, hy: 0.39, hz: 0.43, mass: 7, friction: 0.5, restitution: 0.2 },
  bin: { shape: 'box', hx: 0.26, hy: 0.485, hz: 0.26, mass: 9, friction: 0.55, restitution: 0.2 },
};

/**
 * o: { chunks: [{ x, z, r, statics: [...], props: [indices] }], props: [{ type, x, y, z, yaw }] (city.js),
 *      traffic: [{ x, z, yaw, box }], start: { x, z, heading }, roadHeading(x, z, heading), recoverSpot(x, z, heading) }
 * The static colliders and the scatter props of a chunk are only created when the tuk-tuk gets within NEAR metres of it,
 * and removed again beyond FAR.
 */
const NEAR = 110, FAR = 180;
const VMAX = 30; // m/s: the fastest anything may throw the tuk-tuk (see step()); stage 4: api.vmax, raised while the Yaba boost is on
export function createPhysics(RAPIER, o) {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  const fixed = (desc, groups, friction = 0.6, restitution = 0.05) =>
    world.createCollider(desc.setCollisionGroups(groups).setFriction(friction).setRestitution(restitution));
  const yawQ = (yaw) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });

  // ---- the ground: every road is flat, so one big slab. Kerbs + pavements, shop fronts and street furniture come per chunk. ----
  fixed(RAPIER.ColliderDesc.cuboid(3000, 1, 3000).setTranslation(0, -1, -650), GROUPS.GROUND, 0.7);
  const makeStatic = (ob) => {
    let d;
    if (ob.shape === 'hull') { // kerb + pavement as a wedge-fronted slab: the kerb is a bump the wheels can climb
      d = RAPIER.ColliderDesc.convexHull(new Float32Array(ob.pts));
      if (!d) return null;
      return fixed(d, GROUPS.GROUND, 0.7);
    }
    if (ob.shape === 'cyl') d = RAPIER.ColliderDesc.cylinder(ob.hh, ob.r).setTranslation(ob.x, (ob.y ?? 0) + ob.hh, ob.z);
    else {
      d = RAPIER.ColliderDesc.cuboid(ob.hx, ob.hy, ob.hz).setTranslation(ob.x, (ob.y ?? 0) + ob.hy, ob.z);
      if (ob.yaw) d.setRotation(yawQ(ob.yaw));
    }
    return fixed(d, GROUPS.STATIC, ob.friction ?? 0.3, ob.restitution ?? 0.15);
  };

  // ---- the tuk-tuk ---------------------------------------------------------------------------
  const st = o.start || { x: 0, z: 0, heading: 0 };
  const ctrl = new TukTukController(RAPIER, world, { x: st.x, z: st.z, roadHeading: o.roadHeading, recoverSpot: o.recoverSpot });

  // ---- traffic: kinematic boxes that follow the traffic (vehicles.js: position + yaw) and shove the tuk-tuk ------
  const traffic = (o.traffic || []).map((v) => {
    const b = v.box; // { min:[x,y,z], max:[x,y,z] } in the vehicle's own space
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(v.x, v.y || 0, v.z).setRotation(yawQ(v.yaw)));
    const hx = (b.max[0] - b.min[0]) / 2, hy = (b.max[1] - b.min[1]) / 2 - 0.1, hz2 = (b.max[2] - b.min[2]) / 2, r = Math.min(0.18, hx * 0.4);
    world.createCollider(RAPIER.ColliderDesc.roundCuboid(Math.max(0.05, hx - r), hy - r, hz2 - r, r)
      .setTranslation((b.max[0] + b.min[0]) / 2, (b.max[1] + b.min[1]) / 2 + 0.1, (b.max[2] + b.min[2]) / 2)
      .setCollisionGroups(GROUPS.TRAFFIC).setFriction(0.3).setRestitution(0.2), body);
    return { v, body, x: v.x, z: v.z, y: v.y || 0, yaw: v.yaw, hx, hz: hz2 };
  });
  const syncTraffic = () => {
    for (const t of traffic) {
      const x = t.v.x, z = t.v.z, yaw = t.v.yaw, y = t.v.y || 0; // stage 3: a vehicle back in the pool waits under the road (y = -40)
      if (x === t.x && z === t.z && yaw === t.yaw && y === t.y) continue;
      if (y !== t.y || Math.abs(z - t.z) > 4 || Math.abs(x - t.x) > 4) { t.body.setTranslation({ x, y, z }, true); t.body.setRotation(yawQ(yaw), true); } // put somewhere else
      else { t.body.setNextKinematicTranslation({ x, y, z }); t.body.setNextKinematicRotation(yawQ(yaw)); }
      t.x = x; t.z = z; t.y = y; t.yaw = yaw;
    }
  };

  // ---- scatterable props: light dynamic bodies, asleep until something hits them. Bodies are made with their chunk. ----
  const props = (o.props || []).map((p, index) => {
    const y = p.y ?? 0, q0 = yawQ(p.yaw || 0);
    return { index, type: p.type, def: p, body: null, home: { x: p.x, y, z: p.z, q: q0 }, pose: { x: p.x, y, z: p.z, q: { ...q0 } }, prev: { x: p.x, y, z: p.z }, moved: false, awake: false, dirty: false };
  });
  const live = []; // the props that have a body
  const makeProp = (p) => {
    const t = PROP_TYPES[p.type];
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.home.x, p.home.y, p.home.z).setRotation(p.home.q)
      .setLinearDamping(0.15).setAngularDamping(0.6).setCanSleep(true).setSleeping(true));
    const hy = t.shape === 'cyl' ? t.hh : t.hy;
    const d = t.shape === 'cyl' ? RAPIER.ColliderDesc.cylinder(t.hh, t.r) : RAPIER.ColliderDesc.cuboid(t.hx, t.hy, t.hz);
    world.createCollider(d.setTranslation(0, hy, 0).setMass(t.mass).setFriction(t.friction).setRestitution(t.restitution).setCollisionGroups(GROUPS.PROP), body);
    p.body = body; live.push(p); byHandle.set(body.handle, p);
  };
  let scattered = 0;
  const resetProp = (p) => {
    p.body.setTranslation(p.home, false); p.body.setRotation(p.home.q, false);
    p.body.setLinvel({ x: 0, y: 0, z: 0 }, false); p.body.setAngvel({ x: 0, y: 0, z: 0 }, false); p.body.sleep();
    p.pose.x = p.prev.x = p.home.x; p.pose.y = p.prev.y = p.home.y; p.pose.z = p.prev.z = p.home.z; Object.assign(p.pose.q, p.home.q);
    p.pose.cx = undefined; p.moved = false; p.awake = false; p.dirty = true;
  };
  let propTick = 0;
  const far = (ax, az, bx, bz, d) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz) > d * d;
  const byHandle = new Map();  // rigid-body handle -> prop
  let active = [], was = [];
  const movedList = [];        // knocked over at some point: put back once the tuk-tuk is far away
  const touch = (b) => {
    const p = byHandle.get(b.handle);
    if (!p) return;
    const t = b.translation(), q = b.rotation();
    p.prev.x = p.pose.cx ?? t.x; p.prev.y = p.pose.cy ?? t.y; p.prev.z = p.pose.cz ?? t.z;
    p.pose.cx = t.x; p.pose.cy = t.y; p.pose.cz = t.z;
    p.pose.q.x = q.x; p.pose.q.y = q.y; p.pose.q.z = q.z; p.pose.q.w = q.w;
    if (!p.moved && (Math.abs(t.x - p.home.x) + Math.abs(t.z - p.home.z) > 0.25 || Math.abs(q.x) + Math.abs(q.z) > 0.2)) { p.moved = true; scattered++; movedList.push(p); }
    if (t.y < -5) { resetProp(p); return; }
    p.awake = true; p.dirty = true; p.tick = propTick;
    active.push(p);
  };
  const stepProps = () => { // after world.step(): remember where the moving ones are (only the awake bodies are visited)
    propTick++;
    const t = was; was = active; active = t; active.length = 0;
    world.forEachActiveRigidBody(touch);
    for (const p of was) if (p.tick !== propTick && p.awake) { // came to rest: one last update of its mesh
      p.awake = false; p.dirty = true;
      if (p.pose.cx !== undefined) { p.pose.x = p.pose.cx; p.pose.y = p.pose.cy; p.pose.z = p.pose.cz; }
    }
    if (propTick % 30 === 0) {
      for (let i = movedList.length - 1; i >= 0; i--) {
        const p = movedList[i];
        if (!p.moved || !p.body) { movedList.splice(i, 1); continue; }
        if (!p.awake && far(ctrl.cur.x, ctrl.cur.z, p.home.x, p.home.z, 75) && far(ctrl.cur.x, ctrl.cur.z, p.pose.x, p.pose.z, 75)) { resetProp(p); movedList.splice(i, 1); }
      }
    }
  };

  // ---- chunks: colliders appear as the tuk-tuk approaches, and go again when it has left them far behind --------
  // (a Rapier step costs time for every body and collider in the world, asleep or not: ~0.2 ms with the 5 or 6 chunks
  // round the tuk-tuk, ~3 ms with the whole route loaded)
  const chunks = o.chunks || [];
  let made = 0, statics = 0, lastX = Infinity, lastZ = Infinity;
  const unmake = (c) => {
    for (const col of c.cols) world.removeCollider(col, false);
    statics -= c.cols.length; c.cols = null;
    for (const i of c.props) {
      const p = props[i]; if (!p.body) continue;
      byHandle.delete(p.body.handle); world.removeRigidBody(p.body); p.body = null;
      p.pose.x = p.prev.x = p.home.x; p.pose.y = p.prev.y = p.home.y; p.pose.z = p.prev.z = p.home.z; Object.assign(p.pose.q, p.home.q);
      p.pose.cx = undefined; p.moved = false; p.awake = false; p.dirty = true;
    }
    c.made = false; made--;
  };
  const ensure = (x, z, force = false) => {
    if (!force && !far(x, z, lastX, lastZ, 12)) return;
    lastX = x; lastZ = z;
    let gone = false;
    for (const c of chunks) {
      const d = Math.hypot(c.x - x, c.z - z) - c.r;
      if (c.made) { if (d > FAR) { unmake(c); gone = true; } continue; }
      if (d > NEAR) continue;
      c.made = true; made++; c.cols = [];
      for (const ob of c.statics) { const col = makeStatic(ob); if (col) c.cols.push(col); }
      statics += c.cols.length;
      for (const i of c.props) makeProp(props[i]);
    }
    if (gone) { for (let i = live.length - 1; i >= 0; i--) if (!live[i].body) live.splice(i, 1); }
  };
  ensure(st.x, st.z, true);

  // ---- fixed step + interpolation ----------------------------------------------------------------
  let acc = 0, ms = 0, steps = 0;
  const now = typeof performance !== 'undefined' ? () => performance.now() : () => 0;
  const api = {
    RAPIER, world, ctrl, props, traffic, TUNE, STEP,
    ms: 0, msMax: 0, stepsPerFrame: 0, alpha: 0, clamped: 0, vmax: VMAX, VMAX,
    onStep: o.onStep || null, // stage 4: called before every fixed step (the traffic drivers move in the same steps)
    get scattered() { return scattered; },
    step(input) {
      if (input) ctrl.setInput(input);
      ensure(ctrl.cur.x, ctrl.cur.z);
      if (api.onStep) api.onStep(STEP);
      syncTraffic();
      ctrl.preStep(STEP);
      world.step();
      { // stage 3 safety net: a kinematic vehicle that ends up inside the tuk-tuk can fire it off like a cannon.
        // Nothing in this game does 110 km/h, so anything beyond that is the solver, not driving. (Stage 4: raise VMAX if the boost needs it.)
        const b = ctrl.body, lv = b.linvel(), h2 = lv.x * lv.x + lv.z * lv.z;
        const VM = api.vmax;
        if (h2 > VM * VM || lv.y > 9) {
          const k = h2 > VM * VM ? VM / Math.sqrt(h2) : 1, av = b.angvel(), a2 = av.x * av.x + av.y * av.y + av.z * av.z;
          b.setLinvel({ x: lv.x * k, y: Math.min(lv.y, 9), z: lv.z * k }, true);
          if (a2 > 64) { const q = 8 / Math.sqrt(a2); b.setAngvel({ x: av.x * q, y: av.y * q, z: av.z * q }, true); }
          api.clamped++;
        }
      }
      ctrl.postStep(STEP);
      stepProps();
      steps++;
    },
    /** Advance by a rendered frame's dt: 0..3 fixed steps, then blend the last two for drawing. */
    update(dt, input) {
      const t0 = now();
      acc += Math.min(dt, 0.05);
      let n = 0;
      while (acc >= STEP && n < 4) { api.step(input); acc -= STEP; n++; }
      if (n === 4) acc = 0;
      const a = api.alpha = acc / STEP;
      ctrl.interpolate(a);
      for (const p of active) {
        if (p.pose.cx === undefined) continue;
        p.pose.x = p.prev.x + (p.pose.cx - p.prev.x) * a; p.pose.y = p.prev.y + (p.pose.cy - p.prev.y) * a; p.pose.z = p.prev.z + (p.pose.cz - p.prev.z) * a;
      }
      const d = now() - t0;
      ms += (d - ms) * 0.05; api.ms = ms; if (d > api.msMax) api.msMax = d; api.stepsPerFrame = n;
      return n;
    },
    /** Back to a spot (race again): the tuk-tuk at rest there, every prop back where it was, colliders made round it. */
    reset(x, z, heading = 0) {
      for (const p of live) if (p.moved || p.awake) resetProp(p);
      movedList.length = 0;
      ensure(x, z, true);
      ctrl.teleport(x, z, heading);
      syncTraffic();
      acc = 0;
    },
    resetProps() { for (const p of live) resetProp(p); },
    ensure,
    get chunksMade() { return made; }, get statics() { return statics; }, get liveProps() { return live.length; },
    dispose() {
      ctrl.dispose();
      world.free();
    },
  };
  return api;
}
