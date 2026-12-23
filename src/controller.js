// controller.js — STAGE 1: the tuk-tuk as a real three-wheeled vehicle (Rapier ray-cast vehicle).
// One steered front wheel, two driven + braked rear wheels, a high centre of gravity and soft springs.
// No three.js and no DOM in here (RAPIER is passed in), so the same file runs headless in node for tuning.
//
// Interface (unchanged from the stage 0 arcade controller, so main.js / the rig keep working):
//   controller.update(dt, input)   kept for old callers: just stores the input (physics.js steps the world)
//   controller.apply(group, alpha) writes the interpolated pose, suspension, wheel spin and steering to the model
//   controller.x, .z (settable = teleport), .speed (m/s forward), .heading (rad, + = towards +X), .steer, .odo
// New: .twoWheel { active, time, best, total, count }, .rolled, .drifting, .impact, .accel, TUNE (live tuning).
//
// Axes: forward = -Z, up = +Y, right = +X. The body origin is the model origin (on the road, between the axles).

/** Everything the owner might want to tune lives here (window.__UT.TUNE in the browser, live). */
export const TUNE = {
  // --- mass ---
  mass: 400,            // kg, tuk-tuk + Somchai
  cogHeight: 0.78,      // m above the road. HIGH = tips easily. 0.6 = planted, 0.9 = very tippy
  cogZ: 0.17,           // m behind the model origin (rear axle is at +0.92): ~32% of the weight on the front wheel
  inertia: [330, 320, 125], // kg·m² about X (pitch), Y (yaw), Z (roll)
  // --- suspension (per unit mass, like Bullet) ---
  suspRest: 0.2, suspTravel: 0.13,
  suspStiffness: 46,    // lower = softer, more roll and pitch
  suspCompression: 3.2, suspRelaxation: 4.4,
  // --- tyres ---
  gripFront: 1.25,      // friction (≈ μ)
  gripRear: 1.35,
  driftGrip: 0.5,       // rear friction while DRIFT is held (lower = looser, wilder)
  driftBrake: 0.9,      // m/s² of handbrake drag while drifting
  driftYaw: 1.1,        // extra yaw kick from the steering while drifting (rad/s²)
  driftSlipMax: 0.6,    // rad: the slide is held to about this angle (higher = more sideways, easier to spin)
  driftRecover: 0.35,   // s for the rear grip to come back after letting go
  // --- engine / brakes ---
  cruise: 13.5,         // m/s ≈ 49 km/h (auto-accelerate target, the stage 0 speed)
  topSpeed: 19.5,       // m/s ≈ 70 km/h with GAS held
  reverseSpeed: 5,
  accelGain: 1.4,       // 1/s: how hard it chases the target speed
  accelMax: 7.2,        // m/s²
  engineBrake: 2.2,     // m/s² when lifting off
  brakeDecel: 9.5,      // m/s² with BRAKE held
  // --- steering ---
  steerRate: 6,         // 1/s input smoothing (stage 0 value)
  steerMax: 0.58,       // rad at walking pace
  latAccel: 8.6,        // m/s²: the steering lock shrinks with speed so that full lock asks for this much cornering
  latAccelBoost: 0.3,   // ...plus this fraction more at top speed (GAS held): fast = twitchy = easier to roll
  alignGain: 1.5,       // self-centring along the street when the steering is let go (0 = off)
  headingLimit: 0.55,   // rad: above alignSpeed, full lock fades out this far off the street direction (0 = off)
  alignSpeed: 5,        // m/s: below this the assists are off (U-turns, parking)
  // --- roll / two-wheel lift ---
  rollGain: 0.6,        // how much of the tyres' side force tips the body (1 = physical, lower = harder to lift a wheel)
  liftPush: 0.3,        // holding a hard turn makes Somchai throw his weight out: roll gain grows by this fraction...
  liftHold: [0.5, 1.05],// ...between these seconds of holding full lock (a tap never lifts a wheel, a held turn does)
  liftSpeed: 8,         // m/s: no wheel lifting below this
  leanTorque: 0.3,      // steering "lean" while on two wheels, as a fraction of the torque that holds it at the balance point
  rollSaveSpeed: 15,    // m/s: below this, steering alone will not roll it right over (0 = it can always go over)
  liftDamping: 10,      // 1/s roll damping while a rear wheel is in the air (higher = slower, easier balance)
  // --- rollover ---
  recoverDelay: 1.5,    // s on its side / roof before the comic hop puts it back
  recoverTime: 0.7,     // s the hop takes
  recoverHop: 0.9,      // m
  // --- cosmetics ---
  visualLean: 0.004,    // rad of extra body lean per m/s² of cornering (on top of the real suspension roll)
};

const G_GROUND = 1, G_STATIC = 2, G_CHASSIS = 4, G_PROP = 8, G_TRAFFIC = 16, G_GUARD = 32;
export const GROUPS = {
  GROUND: (G_GROUND << 16) | (G_CHASSIS | G_PROP),
  STATIC: (G_STATIC << 16) | (G_CHASSIS | G_PROP | G_GUARD),
  CHASSIS: (G_CHASSIS << 16) | (G_GROUND | G_STATIC | G_PROP | G_TRAFFIC),
  GUARD: (G_GUARD << 16) | (G_STATIC | G_PROP | G_TRAFFIC),
  PROP: (G_PROP << 16) | 0xffff,
  TRAFFIC: (G_TRAFFIC << 16) | (G_CHASSIS | G_PROP | G_GUARD),
  WHEEL_RAY: (0xffff << 16) | G_GROUND, // wheels only ever stand on the road / pavement
};

// wheel layout (must match tuktuk.js): [x, z, radius]
const WHEELS = [[0, -1.42, 0.235], [-0.63, 0.92, 0.255], [0.63, 0.92, 0.255]];
const WHEELBASE = 2.34, HALF_TRACK = 0.63, GRAV = 9.81;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
/** Rotate vector (x,y,z) by quaternion q into out[]. */
function rot(q, x, y, z, out) {
  const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
  out[0] = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y;
  out[1] = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z;
  out[2] = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x;
  return out;
}
function slerp(a, b, t, out) {
  let d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w, s = 1;
  if (d < 0) { d = -d; s = -1; }
  let ka = 1 - t, kb = t;
  if (d < 0.9995) { const th = Math.acos(d), sn = Math.sin(th); ka = Math.sin((1 - t) * th) / sn; kb = Math.sin(t * th) / sn; }
  out.x = a.x * ka + b.x * kb * s; out.y = a.y * ka + b.y * kb * s; out.z = a.z * ka + b.z * kb * s; out.w = a.w * ka + b.w * kb * s;
  const n = Math.hypot(out.x, out.y, out.z, out.w) || 1;
  out.x /= n; out.y /= n; out.z /= n; out.w /= n;
  return out;
}
const yawQuat = (heading) => ({ x: 0, y: Math.sin(-heading / 2), z: 0, w: Math.cos(-heading / 2) });

export class TukTukController {
  /**
   * @param RAPIER the initialised rapier module
   * @param world  RAPIER.World
   * @param o      { x, z, roadHeading(x, z, heading) -> rad, recoverSpot(x, z, heading) -> { x, z, heading } }
   */
  constructor(RAPIER, world, o = {}) {
    this.R = RAPIER; this.world = world;
    this.T = TUNE;
    // stage 2: where a rolled tuk-tuk is put back: (x, z, heading) -> { x, z, heading } (the nearest lane centre, facing along the road)
    this.recoverSpot = o.recoverSpot ?? ((x, z) => ({ x, z, heading: this.roadHeading(x, z, this.heading) }));
    this.roadHeading = o.roadHeading ?? (() => 0); // stage 2: the track's direction at (x, z)
    this.active = false;   // false = parked (start screen)
    this.input = { steer: 0, gas: 0, brake: 0, drift: false, auto: true };
    this.steer = 0;        // smoothed steering input -1..1
    this.steerAngle = 0;   // front wheel angle (rad, + = right)
    this.speed = 0; this.heading = 0; this.odo = 0; this.time = 0;
    this.vx = 0; this.vz = 0; this.slip = 0; this.roll = 0; this.pitch = 0; this.upY = 1;
    this.accel = 0;        // smoothed forward acceleration (camera lag)
    this.latAcc = 0;       // smoothed cornering acceleration (cosmetic lean)
    this.drifting = false; this.driftGrip = 1; this.driftTime = 0;
    this.holdTime = 0; this.push = 0; this._sd = 0;
    this.contact = [true, true, true];
    this.spin = [0, 0, 0]; // wheel rotation (rad)
    this.twoWheel = { active: false, time: 0, best: 0, total: 0, count: 0 };
    this.rolled = false; this.rolledTime = 0; this.stuckTime = 0; this.recovering = 0; this.rollovers = 0;
    // stage 4, the Yaba boost (yaba.js drives these; TUNE is untouched):
    this.boost = 0;        // 0..1: nitrous. The target speed rises to boostSpeed and a strong push is added along the nose
    this.boostSpeed = 45;  // m/s
    this.boostAccel = 16;  // m/s² of extra push at boost = 1
    this.shed = 0;         // m/s² of extra drag while still above topSpeed after a boost (so it comes back down in a few seconds)
    this.impact = 0;       // strength of the newest hit (m/s of velocity change); main.js reads and clears it
    this.impacts = 0;
    this._lv = [0, 0, 0];
    this._f = [0, 0, -1]; this._u = [0, 1, 0]; this._r = [1, 0, 0]; this._t = [0, 0, 0];
    // interpolation: previous and current pose (physics.js calls snapshot() after each fixed step)
    this.prev = { x: 0, y: 0, z: 0, q: { x: 0, y: 0, z: 0, w: 1 }, susp: [0, 0, 0] };
    this.cur = { x: 0, y: 0, z: 0, q: { x: 0, y: 0, z: 0, w: 1 }, susp: [0, 0, 0] };
    this.pose = { x: 0, y: 0, z: 0, q: { x: 0, y: 0, z: 0, w: 1 }, susp: [0, 0, 0] };
    this._build(o.x ?? 0, o.z ?? 0);
  }

  _build(x, z) {
    const R = this.R, T = this.T, w = this.world;
    const desc = R.RigidBodyDesc.dynamic().setTranslation(x, 0.01, z).setCanSleep(false).setCcdEnabled(true)
      .setLinearDamping(0.02).setAngularDamping(0.25)
      .setAdditionalMassProperties(T.mass, { x: 0, y: T.cogHeight, z: T.cogZ }, { x: T.inertia[0], y: T.inertia[1], z: T.inertia[2] }, { x: 0, y: 0, z: 0, w: 1 });
    const body = this.body = w.createRigidBody(desc);
    const col = (d, groups, fr = 0.25, re = 0.12) => w.createCollider(d.setDensity(0).setFriction(fr).setRestitution(re).setCollisionGroups(groups), body);
    // lower body (floor to waist), cabin + roof, and a low "skirt" that only props / obstacles / traffic can touch
    // (it rides below the floor, where the wheels are, so stools cannot slip under the tuk-tuk)
    this.colliders = [
      col(R.ColliderDesc.roundCuboid(0.62, 0.3, 1.5, 0.08).setTranslation(0, 0.74, -0.02), GROUPS.CHASSIS),
      col(R.ColliderDesc.roundCuboid(0.52, 0.4, 0.95, 0.12).setTranslation(0, 1.52, 0.42), GROUPS.CHASSIS, 0.35, 0.1),
      col(R.ColliderDesc.cuboid(0.66, 0.12, 1.55).setTranslation(0, 0.24, -0.05), GROUPS.GUARD),
    ];
    const v = this.vehicle = w.createVehicleController(body);
    v.indexUpAxis = 1; v.setIndexForwardAxis = 2;
    this.sag = GRAV / 3 / T.suspStiffness; // the three wheels carry about a third of the weight each
    WHEELS.forEach(([wx, wz, r], i) => {
      v.addWheel({ x: wx, y: r + T.suspRest - this.sag, z: wz }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, T.suspRest, r);
      v.setWheelMaxSuspensionForce(i, T.mass * GRAV * 4);
    });
    this._tune();
    for (const p of [this.prev, this.cur, this.pose]) { p.x = x; p.z = z; p.susp.fill(T.suspRest - this.sag); }
  }

  /** Push the live TUNE values into rapier (cheap: called every step so the owner can tune from the console). */
  _tune() {
    const T = this.T, v = this.vehicle;
    for (let i = 0; i < 3; i++) {
      v.setWheelSuspensionStiffness(i, T.suspStiffness);
      v.setWheelSuspensionCompression(i, T.suspCompression);
      v.setWheelSuspensionRelaxation(i, T.suspRelaxation);
      v.setWheelMaxSuspensionTravel(i, T.suspTravel);
      v.setWheelSideFrictionStiffness(i, 1);
    }
    if (T.mass !== this._m || T.cogHeight !== this._h) {
      this._m = T.mass; this._h = T.cogHeight;
      this.body.setAdditionalMassProperties(T.mass, { x: 0, y: T.cogHeight, z: T.cogZ }, { x: T.inertia[0], y: T.inertia[1], z: T.inertia[2] }, { x: 0, y: 0, z: 0, w: 1 }, true);
    }
  }

  // ---- old interface ---------------------------------------------------------
  update(dt, input) { if (input) this.setInput(input); }
  setInput(i) {
    const s = this.input;
    s.steer = clamp(i.steer || 0, -1, 1);
    // stage 0 input had { throttle: -1..1 }; stage 1 has gas / brake / drift / auto
    s.gas = clamp(i.gas ?? Math.max(0, i.throttle || 0), 0, 1);
    s.brake = clamp(i.brake ?? Math.max(0, -(i.throttle || 0)), 0, 1);
    s.drift = !!i.drift; s.auto = i.auto ?? true;
  }
  get cruise() { return this.T.cruise; }
  get x() { return this.pose.x; }
  get z() { return this.pose.z; }
  set x(v) { this.teleport(v, this.cur.z); }
  set z(v) { this.teleport(this.cur.x, v); }
  get kmh() { return Math.abs(this.speed) * 3.6; }

  /** Put the tuk-tuk upright at (x, z) facing `heading`, at rest. */
  teleport(x, z, heading = 0) {
    if (this.recovering) this._endRecover();
    const b = this.body;
    b.setTranslation({ x, y: 0.01, z }, true); b.setRotation(yawQuat(heading), true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.rolledTime = 0; this.stuckTime = 0; this.rolled = false;
    this._read(); this.snapshot(); this._copy(this.cur, this.prev); this._copy(this.cur, this.pose);
  }
  /** Move everything by (dx, dz) keeping speed and attitude: the seamless lap wrap. */
  shift(dx, dz) {
    const b = this.body, t = b.translation();
    b.setTranslation({ x: t.x + dx, y: t.y, z: t.z + dz }, true);
    if (this._rec) { this._rec.x0 += dx; this._rec.z0 += dz; this._rec.x1 += dx; this._rec.z1 += dz; }
    for (const p of [this.prev, this.cur, this.pose]) { p.x += dx; p.z += dz; }
  }

  // ---- fixed step ----------------------------------------------------------------
  _read() {
    const b = this.body, q = b.rotation(), lv = b.linvel();
    const f = rot(q, 0, 0, -1, this._f), u = rot(q, 0, 1, 0, this._u), r = rot(q, 1, 0, 0, this._r);
    this.q = q; this.lv = lv;
    this.vF = lv.x * f[0] + lv.y * f[1] + lv.z * f[2];
    this.vR = lv.x * r[0] + lv.y * r[1] + lv.z * r[2];
    this.heading = Math.atan2(f[0], -f[2]);
    this.upY = u[1];
    this.roll = Math.asin(clamp(r[1], -1, 1));   // + = right side up (leaning left, as in a right turn)
    this.pitch = Math.asin(clamp(f[1], -1, 1));  // + = nose up
    this.speed = this.vF; this.vx = lv.x; this.vz = lv.z;
    const hs = Math.hypot(lv.x, lv.z);
    this.slip = hs > 2 ? Math.atan2(this.vR, Math.abs(this.vF)) : 0; // + = sliding to the right
  }

  /** Called by physics.js before world.step(). h = fixed step (s). */
  preStep(h) {
    const T = this.T, v = this.vehicle, b = this.body, inp = this.input;
    this.time += h;
    if (this.recovering) { this._recoverStep(h); return; }
    this._tune();
    this._read();
    const f = this._f, u = this._u, r = this._r, vF = this.vF;
    const down = this.rolled || this.upY < 0.45;
    this.steer += (inp.steer - this.steer) * (1 - Math.exp(-h * T.steerRate));
    // how long full lock has been held to one side (a tap is a lane change, a held turn lifts a wheel)
    const sd = Math.abs(inp.steer) > 0.7 ? Math.sign(inp.steer) : 0;
    this.holdTime = sd !== 0 && sd === this._sd ? this.holdTime + h : 0;
    this._sd = sd;
    const push = clamp((this.holdTime - T.liftHold[0]) / (T.liftHold[1] - T.liftHold[0]), 0, 1) * clamp((Math.abs(vF) - T.liftSpeed) / 3 + 1, 0, 1);
    this.push += (push - this.push) * (1 - Math.exp(-h * 8));

    // ---- engine / brakes: chase a target speed (keeps the stage 0 "it just goes" feel) ----
    let gas = inp.gas, brake = inp.brake;
    if (!this.active || down) { gas = 0; brake = this.active ? 0 : 1; }
    let aCmd = 0, brakeAcc = 0;
    if (!this.active) brakeAcc = 4;
    else if (down) aCmd = 0;
    else if (brake > 0.02) {
      if (vF > 0.7) brakeAcc = T.brakeDecel * brake;                                   // brake...
      else aCmd = clamp((-T.reverseSpeed * brake - vF) * 2.2, -4.5, 4.5);              // ...then reverse
    } else {
      const target = inp.auto ? T.cruise + (T.topSpeed - T.cruise) * gas : T.topSpeed * gas;
      if (!inp.auto && gas < 0.02) aCmd = vF > 0.3 ? -T.engineBrake * 0.6 : vF < -0.3 ? T.engineBrake : -vF * 3; // coast
      else aCmd = clamp((target - vF) * T.accelGain, -T.engineBrake, T.accelMax * (inp.auto && gas < 0.02 ? 0.85 : 1));
    }
    // ---- stage 4: Yaba boost. The engine chases boostSpeed, and a push straight through the centre of mass does the rest
    // (through the tyres it would only spin them); afterwards the extra speed is shed quickly.
    if (this.active && !down && brake <= 0.02) {
      const top = inp.auto || gas > 0.02 ? T.topSpeed : 0;
      if (this.boost > 0.01) {
        aCmd = Math.max(aCmd, clamp((this.boostSpeed - vF) * T.accelGain, 0, T.accelMax));
        const a = this.boostAccel * this.boost * clamp((this.boostSpeed - vF) / 6, 0, 1) * clamp(this.upY, 0, 1);
        if (a > 0) b.applyImpulse({ x: f[0] * a * T.mass * h, y: 0, z: f[2] * a * T.mass * h }, true);
      } else if (this.shed > 0 && vF > top * 1.04) {
        const a = Math.min(this.shed, (vF - top) / h);
        b.applyImpulse({ x: -f[0] * a * T.mass * h, y: 0, z: -f[2] * a * T.mass * h }, true);
      }
    }
    // ---- handbrake drift: the rear tyres let go, the light tail swings, grip eases back in afterwards ----
    const drift = inp.drift && this.active && !down;
    this.driftGrip += ((drift ? 0 : 1) - this.driftGrip) * (drift ? 1 - Math.exp(-h * 30) : Math.min(1, h / T.driftRecover));
    if (this.driftGrip > 0.999) this.driftGrip = 1;
    this.drifting = drift || (this.driftGrip < 0.6 && Math.abs(this.slip) > 0.15);
    this.driftTime = this.drifting ? this.driftTime + h : 0;
    const rearGrip = T.driftGrip + (T.gripRear - T.driftGrip) * this.driftGrip;
    if (drift) { brakeAcc = Math.max(brakeAcc, T.driftBrake); aCmd = Math.max(aCmd, 0) * 0.6; }
    v.setWheelFrictionSlip(0, T.gripFront); v.setWheelFrictionSlip(1, rearGrip); v.setWheelFrictionSlip(2, rearGrip);
    const eng = -aCmd * T.mass / 2; // rapier drives +Z with a positive force; forward is -Z
    v.setWheelEngineForce(1, eng); v.setWheelEngineForce(2, eng);
    const bImp = brakeAcc * T.mass * h; // rapier's brake is an impulse per step
    v.setWheelBrake(0, drift ? 0 : bImp * 0.3); v.setWheelBrake(1, bImp * (drift ? 0.5 : 0.35)); v.setWheelBrake(2, bImp * (drift ? 0.5 : 0.35));

    // ---- steering: lock shrinks with speed; self-centres along the street like the arcade controller did ----
    const sp = Math.abs(vF);
    const hot = 1 + T.latAccelBoost * clamp((sp - T.cruise) / (T.topSpeed - T.cruise), 0, 1.5);
    const lock = Math.min(T.steerMax, Math.atan(WHEELBASE * T.latAccel * hot * (drift ? 1.5 : 1) / Math.max(sp * sp, 0.01)));
    let ang = this.steer * lock;
    if (vF > T.alignSpeed && !drift && this.driftGrip > 0.9) {
      const k = clamp((vF - T.alignSpeed) / 3, 0, 1);
      const dh = wrapPi(this.heading - this.roadHeading(this.cur.x, this.cur.z, this.heading));
      if (Math.abs(dh) < 1.6) {
        if (T.headingLimit > 0 && this.steer * dh > 0) { const e = Math.abs(dh) / T.headingLimit; ang *= 1 - k * clamp(e * e * e, 0, 1); }
        if (T.alignGain > 0) ang += k * (1 - Math.min(1, Math.abs(inp.steer) * 4)) * clamp(-dh * T.alignGain * 0.25, -lock * 0.7, lock * 0.7);
      }
    }
    // sliding (drift, or just let go of one): with the steering free the front wheel trails along the direction of
    // travel, like a caster, so the tail comes back into line instead of the tuk-tuk darting off where it points
    if (sp > 3 && Math.abs(this.slip) > 0.06 && (this.driftGrip < 1 || Math.abs(this.slip) > 0.3)) {
      const free = 1 - Math.min(1, Math.abs(inp.steer) * 2);
      ang += (clamp(this.slip, -T.steerMax, T.steerMax) - ang) * free * clamp(Math.abs(this.slip) * 5, 0, 1);
    }
    this.steerAngle = ang;
    v.setWheelSteering(0, -ang);

    this._lv[0] = this.lv.x; this._lv[1] = this.lv.y; this._lv[2] = this.lv.z;
    v.updateVehicle(h, undefined, GROUPS.WHEEL_RAY);

    // ---- what rapier's vehicle leaves out ----
    // 1. Body roll from cornering. Rapier applies only ~10% of the tyres' side force at road level; the rest is added
    //    here as a torque about the forward axis, so the high centre of gravity really does tip the tuk-tuk.
    let side = 0;
    for (let i = 0; i < 3; i++) side += v.wheelSideImpulse(i) || 0; // along the axle (-X), N·s this step
    const t = this._t;
    let tx = 0, ty = 0, tz = 0;
    const sliding = clamp(1.25 - Math.abs(this.slip) * 2.5, 0.25, 1) * (0.45 + 0.55 * this.driftGrip); // sliding tyres do not trip it over
    const kRoll = -(T.rollGain * (1 + T.liftPush * this.push) * sliding - 0.1) * side * T.cogHeight; // + = rolls right side up (side > 0 in a left turn)
    tx -= f[0] * kRoll; ty -= f[1] * kRoll; tz -= f[2] * kRoll;
    // 2. Two-wheel riding: Somchai leans with the steering, and the roll is damped so it can be balanced.
    const av = b.angvel();
    const lifted = !down && this.contact[0] && (this.contact[1] !== this.contact[2]) && Math.abs(this.roll) > 0.05 && sp > 5.5;
    if (lifted) {
      const hold = T.mass * GRAV * HALF_TRACK * 0.68; // ≈ torque that holds it at the balance point
      const lean = T.leanTorque * hold * this.steer * h;
      const wRoll = -(av.x * f[0] + av.y * f[1] + av.z * f[2]); // roll rate, + = right side rising
      const damp = -wRoll * T.liftDamping * T.inertia[2] * 1.8 * h * clamp(1.6 - Math.abs(this.roll) * 1.6, 0.25, 1); // (fades past the balance point: then it goes over)
      tx -= f[0] * (lean + damp); ty -= f[1] * (lean + damp); tz -= f[2] * (lean + damp);
    }
    //    Below rollSaveSpeed Somchai catches it before it goes right over (cruising is forgiving; GAS is not).
    if (!down && sp < T.rollSaveSpeed && Math.abs(this.roll) > 0.5 && (this.contact[0] || this.contact[1] || this.contact[2])) {
      const k = clamp((T.rollSaveSpeed - sp) / 2, 0, 1) * clamp((Math.abs(this.roll) - 0.5) * 9, 0, 2.2);
      const save = -Math.sign(this.roll) * k * T.mass * GRAV * HALF_TRACK * 0.68 * h;
      tx -= f[0] * save; ty -= f[1] * save; tz -= f[2] * save;
    }
    // 3. Drift: a little yaw authority from the steering so the slide can be held and caught.
    //    The slide is held near driftSlipMax (yaw is damped as it gets there), so it swings out but does not spin.
    if (this.driftGrip < 0.98 && Math.hypot(this.lv.x, this.lv.z) > 3 && this.contact[0]) {
      const wYaw = -(av.x * u[0] + av.y * u[1] + av.z * u[2]); // heading rate, + = turning right
      const over = clamp((Math.abs(this.slip) - T.driftSlipMax * 0.6) / (T.driftSlipMax * 0.4), 0, 1.5);
      const growing = wYaw * -this.slip > 0 ? 1 : 0.2; // only fight rotation that makes the slide bigger
      let k = (drift ? T.driftYaw * this.steer * (1 - Math.min(1, over)) : 0) - wYaw * over * 6 * growing - Math.sign(-this.slip) * Math.max(0, over - 1) * 8;
      k *= T.inertia[1] * h * (1 - this.driftGrip);
      tx -= u[0] * k; ty -= u[1] * k; tz -= u[2] * k;
    }
    // 4. In the air: gently level out so jumps off kerbs land on the wheels.
    if (!this.contact[0] && !this.contact[1] && !this.contact[2] && this.upY > 0.5) {
      const k = 3.5 * h; tx -= av.x * T.inertia[0] * k; tz -= av.z * T.inertia[2] * k;
    }
    if (tx || ty || tz) { t[0] = tx; t[1] = ty; t[2] = tz; b.applyTorqueImpulse({ x: tx, y: ty, z: tz }, true); }
  }

  /** Called by physics.js after world.step(). */
  postStep(h) {
    if (this.recovering) { this.snapshot(); return; }
    const T = this.T, v = this.vehicle;
    const before = this._lv;
    this._read();
    const lv = this.lv;
    // impact = a sudden change of velocity (the springs and tyres never do more than ~0.4 m/s in one step)
    const dv = Math.hypot(lv.x - before[0], (lv.y - before[1]) * 0.5, lv.z - before[2]);
    if (dv > 0.9) { this.impact = Math.max(this.impact, dv); this.impacts++; }
    this.accel += ((this.vF - (this._vF ?? this.vF)) / h - this.accel) * (1 - Math.exp(-h * 5));
    this._vF = this.vF;
    const yawRate = -this.body.angvel().y;
    this.latAcc += (clamp(yawRate * this.vF, -12, 12) - this.latAcc) * (1 - Math.exp(-h * 6));
    for (let i = 0; i < 3; i++) this.contact[i] = v.wheelIsInContact(i);
    this.odo += this.vF * h;
    const locked = this.input.drift && this.active;
    for (let i = 0; i < 3; i++) if (!(locked && i > 0)) this.spin[i] += this.vF * h / WHEELS[i][2];

    // ---- two-wheel time (for the stage 4 bonus) ----
    const c = this.contact, tw = this.twoWheel;
    const on2 = this.upY > 0.45 && c[0] && (c[1] !== c[2]) && Math.abs(this.roll) > 0.07 && Math.abs(this.vF) > 2.5;
    if (on2) {
      if (!tw.active) { tw.active = true; tw.time = 0; tw.count++; }
      tw.time += h; tw.total += h; if (tw.time > tw.best) tw.best = tw.time;
      tw.grace = 0;
    } else if (tw.active) { tw.grace = (tw.grace || 0) + h; if (tw.grace > 0.12) tw.active = false; }

    // ---- rollover -> wait -> comic hop back onto the wheels ----
    this.rolled = this.upY < 0.35;
    this.rolledTime = this.rolled ? this.rolledTime + h : 0;
    const stuck = this.active && !this.rolled && this.upY < 0.8 && !c[1] && !c[2] && Math.hypot(lv.x, lv.y, lv.z) < 1.2;
    this.stuckTime = stuck ? this.stuckTime + h : 0;
    if (this.rolledTime > T.recoverDelay || this.stuckTime > 2.2) this._startRecover();
    this.snapshot();
  }

  _startRecover() {
    const b = this.body, p = b.translation(), q = b.rotation(), R = this.R;
    // back onto the nearest lane of the road it is on, facing the way the road goes (it carries on sliding a little while it hops)
    const lv = b.linvel(), sp = this.recoverSpot(p.x + lv.x * 0.3, p.z + lv.z * 0.3, this.heading);
    this._rec = { t: 0, x0: p.x, y0: p.y, z0: p.z, q0: { x: q.x, y: q.y, z: q.z, w: q.w }, x1: sp.x, z1: sp.z, q1: yawQuat(sp.heading) };
    this.recovering = 1; this.rollovers++; this.rolled = false; this.rolledTime = 0; this.stuckTime = 0;
    this.twoWheel.active = false;
    b.setBodyType(R.RigidBodyType.KinematicPositionBased, true);
    for (const c of this.colliders) c.setEnabled(false);
  }
  _recoverStep(h) {
    const r = this._rec, T = this.T, b = this.body;
    r.t = Math.min(1, r.t + h / T.recoverTime);
    const e = r.t * r.t * (3 - 2 * r.t);
    // up and over: a hop with a little wind-up squash first, landing from ~8 cm
    const hop = Math.sin(Math.PI * Math.min(1, r.t * 1.04)) * T.recoverHop;
    const y = r.y0 * (1 - e) + 0.08 * e + hop;
    b.setNextKinematicTranslation({ x: r.x0 + (r.x1 - r.x0) * e, y, z: r.z0 + (r.z1 - r.z0) * e });
    b.setNextKinematicRotation(slerp(r.q0, r.q1, Math.min(1, e * 1.25), { x: 0, y: 0, z: 0, w: 1 }));
    if (r.t >= 1) this._endRecover();
  }
  _endRecover() {
    const b = this.body, R = this.R;
    b.setBodyType(R.RigidBodyType.Dynamic, true);
    for (const c of this.colliders) c.setEnabled(true);
    b.setLinvel({ x: 0, y: -0.5, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.recovering = 0; this._rec = null; this._vF = 0;
  }

  /** Store the pose of this step for render interpolation. */
  snapshot() {
    const b = this.body, p = b.translation(), q = b.rotation(), c = this.cur, v = this.vehicle;
    this._copy(c, this.prev);
    c.x = p.x; c.y = p.y; c.z = p.z; c.q.x = q.x; c.q.y = q.y; c.q.z = q.z; c.q.w = q.w;
    const top = this.T.suspRest + this.T.suspTravel;
    for (let i = 0; i < 3; i++) {
      const len = this.recovering ? top : (v.wheelSuspensionLength(i) ?? this.T.suspRest);
      c.susp[i] = this.contact[i] && !this.recovering ? len : Math.min(top, c.susp[i] + 0.012); // droop smoothly when a wheel lifts
    }
  }
  _copy(a, b) { b.x = a.x; b.y = a.y; b.z = a.z; b.q.x = a.q.x; b.q.y = a.q.y; b.q.z = a.q.z; b.q.w = a.q.w; b.susp[0] = a.susp[0]; b.susp[1] = a.susp[1]; b.susp[2] = a.susp[2]; }

  /** Blend the last two physics steps (alpha 0..1) into .pose. */
  interpolate(alpha) {
    const a = this.prev, b = this.cur, p = this.pose;
    p.x = a.x + (b.x - a.x) * alpha; p.y = a.y + (b.y - a.y) * alpha; p.z = a.z + (b.z - a.z) * alpha;
    slerp(a.q, b.q, alpha, p.q);
    for (let i = 0; i < 3; i++) p.susp[i] = a.susp[i] + (b.susp[i] - a.susp[i]) * alpha;
    return p;
  }

  /** Write the pose to the tuk-tuk model (tuktuk.js). The group gets the full rigid-body pose (real roll and pitch). */
  apply(group) {
    const { body, steer, wheels, wheelRadius, glow } = group.userData, p = this.pose, T = this.T;
    group.position.set(p.x, p.y, p.z);
    group.quaternion.set(p.q.x, p.q.y, p.q.z, p.q.w);
    // a touch of extra lean on top of the real suspension roll, and the engine's idle shake (both tiny and smooth:
    // anything bigger read as the lamps flickering in stage 0.6)
    const k = Math.min(1, Math.abs(this.speed) / T.cruise);
    body.rotation.z = clamp(this.latAcc * T.visualLean, -0.05, 0.05);
    body.rotation.x = Math.sin(this.time * 23) * 0.0007 * k;
    body.position.y = (0.5 + 0.5 * Math.sin(this.time * 15)) * 0.0014 * k;
    steer.rotation.y = -this.steerAngle - this.steer * 0.12; // handlebars: the real wheel angle plus a readable bit of input
    if (wheels) {
      const y = (i) => WHEELS[i][2] + T.suspRest - this.sag - p.susp[i];
      wheels.front.position.y = clamp(y(0), wheelRadius.front - 0.07, wheelRadius.front + 0.07);
      wheels.rearL.position.y = y(1); wheels.rearR.position.y = y(2);
      wheels.front.rotation.x = -this.spin[0]; wheels.rearL.rotation.x = -this.spin[1]; wheels.rearR.rotation.x = -this.spin[2];
    }
    if (glow) { // the underglow / light pools stay flat on the road under the tuk-tuk, whatever the body does
      const q = p.q, h = this.heading;
      // local = inverse(body rotation) * yaw-only rotation; position = inverse(body rotation) * (0, -y, 0)
      const iq = { x: -q.x, y: -q.y, z: -q.z, w: q.w }, yq = yawQuat(h);
      glow.quaternion.set(
        iq.w * yq.x + iq.x * yq.w + iq.y * yq.z - iq.z * yq.y,
        iq.w * yq.y - iq.x * yq.z + iq.y * yq.w + iq.z * yq.x,
        iq.w * yq.z + iq.x * yq.y - iq.y * yq.x + iq.z * yq.w,
        iq.w * yq.w - iq.x * yq.x - iq.y * yq.y - iq.z * yq.z);
      const d = rot(iq, 0, -p.y, 0, this._t);
      glow.position.set(d[0], d[1], d[2]);
    }
  }

  /** Free the WASM-side vehicle (the body goes with the world). */
  dispose() { if (this.vehicle) { this.vehicle.free(); this.vehicle = null; } }
}
