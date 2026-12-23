// physics.js — STAGE 1: the Rapier world. Street colliders, the tuk-tuk, kinematic traffic, scatterable props.
// No three.js / DOM in here (RAPIER and plain data are passed in) so it also runs headless in node.
//
//   const phys = createPhysics(RAPIER, { street, obstacles, props, traffic });
//   phys.update(dt, input)      fixed 60 Hz steps + interpolation (ctrl.pose, phys.props[i].pose)
//   phys.ctrl                   the TukTukController (controller.js)
//   phys.wrap(dz)               lap wrap: moves the tuk-tuk, resets the props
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

export function createPhysics(RAPIER, o) {
  const S = o.street;
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = STEP;
  const fixed = (desc, groups, friction = 0.6, restitution = 0.05) =>
    world.createCollider(desc.setCollisionGroups(groups).setFriction(friction).setRestitution(restitution));

  // ---- the street: road, kerb ramps + pavements, shop fronts, end walls ------------------------
  const z0 = (S.zFront ?? 34), z1 = (S.zBack ?? -262), zc = (z0 + z1) / 2, hz = (z0 - z1) / 2 + 10;
  const edge = S.halfRoad, wall = S.halfRoad + S.sidewalk, kerbH = S.kerbHeight ?? 0.165;
  fixed(RAPIER.ColliderDesc.cuboid(60, 1, hz).setTranslation(0, -1, zc), GROUPS.GROUND, 0.7);
  for (const side of [-1, 1]) {
    // kerb + pavement as one long wedge-fronted slab: the kerb is a bump the wheels can climb
    const a = side * (edge - 0.2), b = side * (edge + 0.03), c = side * (wall + 0.6);
    const pts = [];
    for (const z of [zc - hz, zc + hz]) pts.push(a, 0, z, b, kerbH, z, c, kerbH, z, c, -0.6, z, a, -0.6, z);
    fixed(RAPIER.ColliderDesc.convexHull(new Float32Array(pts)), GROUPS.GROUND, 0.7);
    // shop fronts: one smooth wall (the recessed shop mouths are scenery), low friction so a glancing hit slides along
    fixed(RAPIER.ColliderDesc.cuboid(1.5, 6, hz).setTranslation(side * (wall + 1.5), 6, zc), GROUPS.STATIC, 0.12, 0.15);
  }
  fixed(RAPIER.ColliderDesc.cuboid(30, 6, 1).setTranslation(0, 6, (S.zWallFront ?? 26) + 1), GROUPS.STATIC, 0.2);
  fixed(RAPIER.ColliderDesc.cuboid(30, 6, 1).setTranslation(0, 6, (S.zWallBack ?? -250) - 1), GROUPS.STATIC, 0.2);

  // ---- fixed street furniture: poles, gate pillars, carts, parked scooters ... (from city.js) -----
  for (const ob of o.obstacles || []) {
    let d;
    if (ob.shape === 'cyl') d = RAPIER.ColliderDesc.cylinder(ob.hh, ob.r).setTranslation(ob.x, (ob.y ?? 0) + ob.hh, ob.z);
    else {
      d = RAPIER.ColliderDesc.cuboid(ob.hx, ob.hy, ob.hz).setTranslation(ob.x, (ob.y ?? 0) + ob.hy, ob.z);
      if (ob.yaw) d.setRotation({ x: 0, y: Math.sin(ob.yaw / 2), z: 0, w: Math.cos(ob.yaw / 2) });
    }
    fixed(d, GROUPS.STATIC, ob.friction ?? 0.3, ob.restitution ?? 0.15);
  }

  // ---- the tuk-tuk ---------------------------------------------------------------------------
  const ctrl = new TukTukController(RAPIER, world, { x: 0, z: 0, limitX: edge - 1.4, roadHeading: o.roadHeading });

  // ---- traffic: kinematic boxes that follow the traffic "AI" (vehicles.js) and shove the tuk-tuk ------
  const traffic = (o.traffic || []).map((v) => {
    const b = v.box; // { min:[x,y,z], max:[x,y,z] } in the vehicle's own space
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(v.x, 0, v.z));
    const hx = (b.max[0] - b.min[0]) / 2, hy = (b.max[1] - b.min[1]) / 2 - 0.1, hz2 = (b.max[2] - b.min[2]) / 2, r = Math.min(0.18, hx * 0.4);
    world.createCollider(RAPIER.ColliderDesc.roundCuboid(Math.max(0.05, hx - r), hy - r, hz2 - r, r)
      .setTranslation((b.max[0] + b.min[0]) / 2, (b.max[1] + b.min[1]) / 2 + 0.1, (b.max[2] + b.min[2]) / 2)
      .setCollisionGroups(GROUPS.TRAFFIC).setFriction(0.3).setRestitution(0.2), body);
    return { v, body, x: v.x, z: v.z, hx, hz: hz2 };
  });
  const syncTraffic = () => {
    for (const t of traffic) {
      const x = t.v.x, z = t.v.z;
      if (x === t.x && z === t.z) continue;
      if (Math.abs(z - t.z) > 4 || Math.abs(x - t.x) > 4) t.body.setTranslation({ x, y: 0, z }, true); // wrapped round the block
      else t.body.setNextKinematicTranslation({ x, y: 0, z });
      t.x = x; t.z = z;
    }
  };

  // ---- scatterable props: light dynamic bodies, asleep until something hits them ----------------------
  const props = (o.props || []).map((p, index) => {
    const t = PROP_TYPES[p.type], y = p.y ?? 0;
    const q0 = { x: 0, y: Math.sin((p.yaw || 0) / 2), z: 0, w: Math.cos((p.yaw || 0) / 2) };
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, y, p.z).setRotation(q0)
      .setLinearDamping(0.15).setAngularDamping(0.6).setCanSleep(true).setSleeping(true));
    const hy = t.shape === 'cyl' ? t.hh : t.hy;
    const d = t.shape === 'cyl' ? RAPIER.ColliderDesc.cylinder(t.hh, t.r) : RAPIER.ColliderDesc.cuboid(t.hx, t.hy, t.hz);
    world.createCollider(d.setTranslation(0, hy, 0).setMass(t.mass).setFriction(t.friction).setRestitution(t.restitution).setCollisionGroups(GROUPS.PROP), body);
    const pose = { x: p.x, y, z: p.z, q: { ...q0 } };
    return { index, type: p.type, def: p, body, home: { x: p.x, y, z: p.z, q: q0 }, pose, prev: { x: p.x, y, z: p.z }, moved: false, awake: false, dirty: true };
  });
  let scattered = 0;
  const resetProp = (p) => {
    p.body.setTranslation(p.home, false); p.body.setRotation(p.home.q, false);
    p.body.setLinvel({ x: 0, y: 0, z: 0 }, false); p.body.setAngvel({ x: 0, y: 0, z: 0 }, false); p.body.sleep();
    p.pose.x = p.prev.x = p.home.x; p.pose.y = p.prev.y = p.home.y; p.pose.z = p.prev.z = p.home.z; Object.assign(p.pose.q, p.home.q);
    p.pose.cx = undefined; p.moved = false; p.awake = false; p.dirty = true;
  };
  let propTick = 0;
  const stepProps = () => { // after world.step(): remember where the moving ones are
    propTick++;
    for (const p of props) {
      const awake = !p.body.isSleeping();
      if (!awake && !p.awake) {
        // knocked-over props put themselves back once the tuk-tuk is far down the street
        if (p.moved && (propTick + p.index) % 30 === 0 && Math.abs(ctrl.cur.z - p.home.z) > 75 && Math.abs(ctrl.cur.z - p.pose.z) > 75) resetProp(p);
        continue;
      }
      const t = p.body.translation(), q = p.body.rotation();
      p.prev.x = p.pose.cx ?? t.x; p.prev.y = p.pose.cy ?? t.y; p.prev.z = p.pose.cz ?? t.z;
      p.pose.cx = t.x; p.pose.cy = t.y; p.pose.cz = t.z;
      p.pose.q.x = q.x; p.pose.q.y = q.y; p.pose.q.z = q.z; p.pose.q.w = q.w;
      if (!p.moved && (Math.abs(t.x - p.home.x) + Math.abs(t.z - p.home.z) > 0.25 || Math.abs(q.x) + Math.abs(q.z) > 0.2)) { p.moved = true; scattered++; }
      if (t.y < -5) { resetProp(p); continue; }
      p.awake = awake; p.dirty = true;
    }
  };

  // ---- fixed step + interpolation ----------------------------------------------------------------
  let acc = 0, ms = 0, steps = 0;
  const now = typeof performance !== 'undefined' ? () => performance.now() : () => 0;
  const api = {
    RAPIER, world, ctrl, props, traffic, TUNE, STEP,
    ms: 0, msMax: 0, stepsPerFrame: 0, alpha: 0,
    get scattered() { return scattered; },
    step(input) {
      if (input) ctrl.setInput(input);
      syncTraffic();
      ctrl.preStep(STEP);
      world.step();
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
      for (const p of props) {
        if (!p.dirty || p.pose.cx === undefined) continue;
        p.pose.x = p.prev.x + (p.pose.cx - p.prev.x) * a; p.pose.y = p.prev.y + (p.pose.cy - p.prev.y) * a; p.pose.z = p.prev.z + (p.pose.cz - p.prev.z) * a;
      }
      const d = now() - t0;
      ms += (d - ms) * 0.05; api.ms = ms; if (d > api.msMax) api.msMax = d; api.stepsPerFrame = n;
      return n;
    },
    /** Lap wrap: move the tuk-tuk by dz without touching its speed or attitude; put every prop back. */
    wrap(dz) {
      ctrl.shift(0, dz);
      for (const p of props) if (p.moved || p.awake) resetProp(p);
    },
    resetProps() { for (const p of props) resetProp(p); },
    dispose() {
      ctrl.dispose();
      world.free();
    },
  };
  return api;
}
