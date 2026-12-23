// yaba.js — STAGE 4: the Yaba boost. Pink pills float over the road; one tap = ~4 s of nitrous, then the comedown.
// (The pills, the timers, the amounts the picture / the sound / the steering read. The speed itself is in controller.js:
// ctrl.boost; the screen effect is in post.js: setFx; the HUD in hud.js.)
//
//   const yaba = createYaba(scene, track, traffic, player);
//   yaba.reset(mode)             back to the start: 1 pill in the pocket, every pickup back on the road
//   yaba.use()                   take one -> true if it went down
//   yaba.update(dt, ctrl, loc, camera, events)   pushes 'pickup' | 'full' | 'boostEnd' | 'downEnd' | 'beat' onto events
//   yaba.steer(steer, dt)        the comedown's wobbly, late steering (returns the steering to really use)
//   yaba.count / .state ('off' | 'boost' | 'down') / .left (s) / .total (s) / .boost 0..1 / .down 0..1 / .pulse 0..1 / .debt
import * as THREE from 'three';

/** Everything to tune (window.__UT.YABA, live). */
export const YABA = {
  startPills: 1, maxPills: 3,
  boostTime: 4.0,      // s of nitrous per pill
  boostSpeed: 45,      // m/s (162 km/h) the boost reaches for
  boostAccel: 16,      // m/s² of push (on top of the engine)
  vmax: 47,            // physics.js speed cap while the boost / comedown lasts (30 otherwise)
  fov: 15,             // degrees wider at full boost
  shed: 7,             // m/s² shed afterwards until it is back under top speed
  comedown: 3.0,       // s
  debtPerPill: 1.0,    // a pill taken DURING the comedown cancels it, but the next comedown is this much longer (+ half of what was left)...
  debtStack: 1.0,      // ...and one taken during the boost (restarting the 4 s) adds this much
  comedownMax: 7.5,
  wobble: 0.2,         // steering offset at the worst of the comedown (of full lock)
  wobbleHz: 1.15,
  lag: 0.13,           // s the steering runs late in the comedown
  pickupR: 1.9,        // m
  respawn: 30,         // s (FREE DRIVE only: in a race a pill is there once)
  beatBoost: 2.5, beatDown: 1.15, // heartbeats per second
};

export function createYaba(scene, track, traffic, player) {
  const { main } = track, DODGE = track.desc.pillDodge ?? 3.5;
  // ---- where the pills are (the track description): [road, where, metres across, risky]. On a one-way road "risky" = on a
  // lane line between the queues, in the middle of a junction box (cross traffic, red lights), hard by the kerb where things
  // pull out, and down a shortcut. On a two-way road: among the oncoming traffic, and between the pillars of the median. ----
  const spots = track.desc.pills.map(([road, at, lat, risky]) => {
    if (road === 'main') return [main, track.sOf(at), lat, risky, null];
    const q = track.shortcuts[road];
    return [q.path, q.path.len * at, lat, risky, q];
  });
  const st = traffic && traffic.statics ? traffic.statics.get(main) : null;
  const blocked = (s, lat) => { // a parked vehicle or a stall there?
    if (!st) return false;
    for (let k = Math.floor((s - 8) / 20); k <= Math.floor((s + 8) / 20); k++) if (st[k]) for (const it of st[k]) if (!it.closure && Math.abs(it.s - s) < Math.max(it.back, it.front) + 1.6 && Math.abs(it.lat - lat) < it.hw + 0.9) return true;
    return false;
  };
  const pills = spots.map(([path, s, lat, risky, q], i) => {
    if (path === main && !track.opp && blocked(s, lat)) lat = blocked(s, 0) ? (lat > 0 ? lat - DODGE : lat + DODGE) : 0;
    const [x, z] = path.w(lat, s);
    return { i, path, s, lat, x, z, ms: path === main ? s : q.sIn + (s / path.len) * (q.sOut - q.sIn), risky: !!risky, on: true, back: 0, ph: i * 1.7, pop: 0 };
  });

  // ---- the pill: a two-tone capsule that glows, + a soft halo. 2 draw calls for all of them. ----
  const N = pills.length;
  const geo = new THREE.CapsuleGeometry(0.17, 0.36, 5, 14);
  { // top half hot pink, bottom half pale: vertex colours (HDR, so the bloom picks it up)
    const p = geo.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const top = p.getY(i) > 0; c[i * 3] = top ? 3.0 : 2.3; c[i * 3 + 1] = top ? 0.22 : 1.5; c[i * 3 + 2] = top ? 1.25 : 1.9; }
    geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  }
  const pillMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const mesh = new THREE.InstancedMesh(geo, pillMat, N);
  mesh.name = 'pills'; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.layers.set(1);
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  { const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,120,200,1)'); gr.addColorStop(0.35, 'rgba(255,46,136,.45)'); gr.addColorStop(1, 'rgba(255,46,136,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  const haloTex = new THREE.CanvasTexture(cv); haloTex.colorSpace = THREE.SRGBColorSpace;
  const haloMat = new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: 0.8 });
  // halo = a soft disc + a thin beam of light standing over the pill (so it reads from far down the street), one quad pair
  const haloGeo = new THREE.BufferGeometry();
  { const quad = (w, h, y) => [-w, y - h, 0, w, y - h, 0, w, y + h, 0, -w, y + h, 0];
    haloGeo.setAttribute('position', new THREE.Float32BufferAttribute([...quad(0.5, 0.5, 0), ...quad(0.1, 2.1, 1.8)], 3));
    haloGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
    haloGeo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); }
  const halo = new THREE.InstancedMesh(haloGeo, haloMat, N);
  halo.name = 'pillHalos'; halo.frustumCulled = false; halo.instanceMatrix.setUsage(THREE.DynamicDrawUsage); halo.renderOrder = 4; halo.layers.set(1);
  scene.add(mesh, halo);

  // ---- on the tuk-tuk: a cyan flame from the tail pipe, and Somchai's lenses flashing pink (both only drawn while boosting) ----
  const body = player.userData.body;
  const flameGeo = new THREE.ConeGeometry(0.085, 1, 12, 4, true);
  flameGeo.rotateX(Math.PI / 2); flameGeo.translate(0, 0, 0.5); // base at z = 0, tip at z = +1 (backwards)
  { const p = flameGeo.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = 1 - p.getZ(i), w = k * k; c[i * 3] = 0.25 * w + 1.6 * w * w * w; c[i * 3 + 1] = 1.9 * w; c[i * 3 + 2] = 2.6 * k; }
    flameGeo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  const addMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const flame = new THREE.Mesh(flameGeo, addMat);
  flame.name = 'boostFlame'; flame.position.set(0.46, 0.27, 1.63); flame.visible = false; flame.renderOrder = 5; flame.layers.set(1);
  body.add(flame);
  // two little ovals just in front of the aviators (somchai.js: x = ±0.0345, y = EY - 0.002 = 1.612, z = EZ = -0.59)
  const lens = new THREE.Mesh(new THREE.CircleGeometry(1, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 0.3, 1.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  lens.name = 'shadesFlash'; lens.visible = false; lens.renderOrder = 5; lens.layers.set(1);
  const lens2 = lens.clone(); lens2.name = 'shadesFlash2';
  body.add(lens, lens2);
  for (const [m, x] of [[lens, -0.0345], [lens2, 0.0345]]) { m.position.set(x, 1.612, -0.598); m.scale.set(0.03, 0.025, 1); }

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), eu = new THREE.Euler(), pv = new THREE.Vector3(), sc = new THREE.Vector3();
  let time = 0, beatT = 0, mode = 'race', steerLag = 0, steerT = 0;
  const api = {
    YABA, pills, mesh, halo, flame, lens: [lens, lens2],
    /** Leaving this track: the pills off the road, the flame and the lenses off the tuk-tuk. */
    dispose() {
      scene.remove(mesh, halo); body.remove(flame, lens, lens2);
      geo.dispose(); haloGeo.dispose(); flameGeo.dispose(); lens.geometry.dispose();
      pillMat.dispose(); haloMat.dispose(); haloTex.dispose(); addMat.dispose(); lens.material.dispose(); mesh.dispose(); halo.dispose();
    },
    count: YABA.startPills, state: 'off', left: 0, total: 1, boost: 0, down: 0, pulse: 0, debt: 0, used: 0, picked: 0,
    reset(m = 'race') {
      mode = m; api.count = YABA.startPills; api.state = 'off'; api.left = 0; api.boost = api.down = api.pulse = 0; api.debt = 0; api.used = 0; api.picked = 0;
      steerLag = 0; beatT = 0;
      for (const p of pills) { p.on = true; p.back = 0; p.pop = 0; p.bump = 0; }
      flame.visible = lens.visible = lens2.visible = false;
    },
    /** The race is over: whatever was going on stops (the picture eases back by itself). */
    stop(ctrl) { api.state = 'off'; api.left = 0; if (ctrl) { ctrl.boost = 0; ctrl.shed = YABA.shed; } },
    /** Take a pill. During the comedown it cancels it (and the next one is longer); during the boost it starts the 4 s again. */
    use() {
      if (api.count <= 0) return false;
      api.count--; api.used++;
      if (api.state === 'down') api.debt = Math.min(YABA.comedownMax - YABA.comedown, api.debt + api.left * 0.5 + YABA.debtPerPill);
      else if (api.state === 'boost') api.debt = Math.min(YABA.comedownMax - YABA.comedown, api.debt + YABA.debtStack);
      api.state = 'boost'; api.left = api.total = YABA.boostTime; beatT = 0;
      return true;
    },
    /** The comedown's steering: a slow sway plus a little lateness. Anything else: straight through. */
    steer(s, dt) {
      if (api.down < 0.01) { steerLag = s; return s; }
      steerT += dt;
      steerLag += (s - steerLag) * (1 - Math.exp(-dt / (YABA.lag * api.down + 0.001)));
      const w = Math.sin(steerT * 6.283 * YABA.wobbleHz) * 0.75 + Math.sin(steerT * 6.283 * YABA.wobbleHz * 2.3 + 1) * 0.25;
      return Math.max(-1, Math.min(1, steerLag + w * YABA.wobble * api.down));
    },
    update(dt, ctrl, loc, camera, ev) {
      time += dt;
      // ---- the timers ----
      if (api.state === 'boost') {
        api.left -= dt;
        if (api.left <= 0) { api.state = 'down'; api.left = api.total = YABA.comedown + api.debt; api.debt = 0; beatT = 0.25; ev.push({ type: 'boostEnd', len: api.total }); }
      } else if (api.state === 'down') {
        api.left -= dt;
        if (api.left <= 0) { api.state = 'off'; api.left = 0; ev.push({ type: 'downEnd' }); }
      }
      const bT = api.state === 'boost' ? Math.min(1, api.left / 0.45) : 0;                         // eases out over the last 0.45 s
      const dT = api.state === 'down' ? Math.min(1, api.left / 0.9, (api.total - api.left) / 0.45 + 0.15) : 0; // in over 0.4 s, out over the last 0.9 s
      api.boost += (bT - api.boost) * (1 - Math.exp(-dt * (bT > api.boost ? 9 : 6)));
      api.down += (dT - api.down) * (1 - Math.exp(-dt * 7));
      if (api.boost < 0.002) api.boost = 0; if (api.down < 0.002) api.down = 0;
      ctrl.boost = api.state === 'boost' ? 1 : 0; ctrl.boostSpeed = YABA.boostSpeed; ctrl.boostAccel = YABA.boostAccel;
      ctrl.shed = api.state === 'boost' ? 0 : YABA.shed;
      // ---- the heart: pounding in the boost, slow and heavy afterwards ----
      api.pulse *= Math.exp(-dt * 7);
      if (api.state !== 'off') {
        beatT -= dt;
        if (beatT <= 0) {
          const k = api.state === 'boost' ? 1 : 0.5;
          beatT += 1 / (api.state === 'boost' ? YABA.beatBoost : YABA.beatDown * (0.75 + 0.25 * api.left / api.total));
          api.pulse = 1; ev.push({ type: 'beat', k });
        }
      }
      // ---- pickups ----
      const px = ctrl.x, pz = ctrl.z, R2 = YABA.pickupR * YABA.pickupR;
      camera.getWorldQuaternion(q);
      for (const p of pills) {
        if (!p.on) {
          if (p.pop > 0) p.pop = Math.max(0, p.pop - dt * 4);
          if (mode !== 'race' && (p.back -= dt) <= 0 && (p.x - px) ** 2 + (p.z - pz) ** 2 > 3600) p.on = true;
        } else if ((p.x - px) ** 2 + (p.z - pz) ** 2 < R2 && ctrl.active) {
          p.on = false; p.back = YABA.respawn; p.pop = 1; api.picked++;
          if (api.count < YABA.maxPills) { api.count++; ev.push({ type: 'pickup', pill: p }); } else ev.push({ type: 'full', pill: p });
        }
        const show = p.on ? 1 : p.pop, y = 1.2 + Math.sin(time * 2.2 + p.ph) * 0.12 + (p.on ? 0 : (1 - p.pop) * 1.4);
        if (p.bump > 0) p.bump = Math.max(0, p.bump - dt * 2.5); // (stage 5: a rival took a copy: it flares, and stays)
        const k = show * 2.2 * (p.on ? 1 : 1.4) * (1 + 0.9 * (p.bump || 0));
        eu.set(0.5, time * 2.6 + p.ph, 0.45, 'YXZ'); qa.setFromEuler(eu);
        m4.compose(pv.set(p.x, y, p.z), qa, sc.set(k, k, k)); mesh.setMatrixAt(p.i, m4);
        const h = show * (3.4 + Math.sin(time * 5 + p.ph) * 0.3);
        m4.compose(pv, q, sc.set(h, h, h)); halo.setMatrixAt(p.i, m4);
      }
      mesh.instanceMatrix.needsUpdate = true; halo.instanceMatrix.needsUpdate = true;
      // ---- flame + shades ----
      const on = api.boost > 0.02;
      if (flame.visible !== on) flame.visible = lens.visible = lens2.visible = on;
      if (on) {
        const f = 0.8 + 0.2 * Math.sin(time * 41) * Math.sin(time * 17.3) + 0.12 * Math.sin(time * 9.1);
        flame.scale.set(1 + 0.5 * api.boost, 1 + 0.5 * api.boost, (0.5 + 0.95 * f) * api.boost);
        const a = api.boost * (0.55 + 0.45 * Math.sin(time * 6.283 * YABA.beatBoost) ** 2);
        lens.material.opacity = a;
      }
    },
  };
  return api;
}
