// probe.js — environment probes: what chrome, glass and car paint reflect.
// The probes are cube-map renders of the REAL street (neon signs, shopfronts,
// lamps, other traffic), pre-filtered with PMREM so rough and glossy surfaces
// both sample them correctly.
//   fixed   one capture in the middle of the street at boot: used by the city
//           (scene.environment) and by the vehicles on Low.
//   live    Ultra / High. A probe that follows the player: one cube face is
//           re-rendered every `every` frames (Ultra 2, High 4), then the set is
//           filtered into the idle one of two PMREM targets and the vehicle shader
//           cross-fades to it (materials.js). The shader parallax-corrects both
//           probes against the street's box, so between captures the reflections
//           keep sliding correctly and the cross-fade never shows a double image.
//           Cost: one small (256 px), heavily culled extra scene pass every other frame at most.
import * as THREE from 'three';

const SIZE = 256;
const LAYER = 3;                 // what the probes see: buildings, signs, halos, traffic bodies, plain road
const SEEN = /^(city\d|shop\d|signs$|cityGlow$|roadStreaks$|roadBasic|body$|shell$|glow$|halo$)/;

export function createProbes(renderer, scene, M, hooks) {
  const cubeRT = new THREE.WebGLCubeRenderTarget(SIZE, { type: THREE.HalfFloatType, generateMipmaps: false });
  // Probes only draw the big, bright things within 150 m (no pedestrians, props, wheels, towers):
  // a face costs a fraction of a normal view.
  const cube = new THREE.CubeCamera(0.4, 150, cubeRT);
  for (const cam of cube.children) cam.layers.set(LAYER);
  scene.traverse((o) => { if (o.isLight || (o.isMesh && SEEN.test(o.name))) o.layers.enable(LAYER); });
  const pm = new THREE.PMREMGenerator(renderer);
  let every = 0, face = 0, tick = 0, target = 0, hold = 0, cycle = 0, fade = 0.12, lastX = 0, lastZ = 0;
  // stage 2: the shader parallax-corrects against the street's box in ROAD space, so each capture remembers the road there:
  // hooks.frame(x, z) -> [cos, sin of the road's heading, the probe's offset from the centre line, half the street's width]
  const frameOf = (x, z) => (hooks.frame ? hooks.frame(x, z) : [1, 0, x, 10.3]);
  let pending = [1, 0, 0, 10.3];

  const renderFaces = (from, to) => {
    const restore = hooks.before();
    const rt = renderer.getRenderTarget(), xr = renderer.xr.enabled;
    renderer.xr.enabled = false;
    for (let i = from; i < to; i++) { renderer.setRenderTarget(cubeRT, i); renderer.render(scene, cube.children[i]); }
    renderer.setRenderTarget(rt);
    renderer.xr.enabled = xr;
    restore();
  };
  const place = (x, y, z) => { cube.position.set(x, y, z); cube.updateMatrixWorld(true); };

  // fixed probe (also sets the CubeCamera up for this renderer's coordinate system)
  const fxAt = () => (typeof hooks.fixedAt === 'function' ? hooks.fixedAt() : hooks.fixedAt || [0, -64]);
  const fx = fxAt();
  place(fx[0], 2.4, fx[1]);
  { const restore = hooks.before(); cube.update(renderer, scene); restore(); }
  const fixed = pm.fromCubemap(cubeRT.texture);
  const A = pm.fromCubemap(cubeRT.texture), B = pm.fromCubemap(cubeRT.texture);
  scene.environment = fixed.texture;
  M.setVehicleEnv(fixed.texture, fixed.texture);

  /** Capture all six faces right now into probe A and show it (tier switch, start, teleport). */
  const snap = (x, z) => {
    place(x, 1.25, z);
    renderFaces(0, 6);
    pm.fromCubemap(cubeRT.texture, A);
    M.probeA.value.copy(cube.position); M.probeB.value.copy(cube.position);
    M.frameA.value.fromArray(frameOf(x, z)); M.frameB.value.copy(M.frameA.value);
    M.envMix.value = 0; target = 0; face = 0; tick = 0; hold = 0; cycle = 0; lastX = x; lastZ = z;
  };

  return {
    fixed, cube,
    /** STAGE 6: another track stands in the scene now: see its meshes, capture its street again. (x, z) = where the tuk-tuk is. */
    refresh(x = 0, z = 0) {
      scene.traverse((o) => { if (o.isLight || (o.isMesh && SEEN.test(o.name))) o.layers.enable(LAYER); });
      const f = fxAt();
      place(f[0], 2.4, f[1]);
      { const restore = hooks.before(); cube.update(renderer, scene); restore(); }
      pm.fromCubemap(cubeRT.texture, fixed);
      if (every) snap(x, z);
    },
    get live() { return every > 0; },
    /** n = re-render one cube face every n frames (0 = off: vehicles use the fixed probe). */
    setLive(n, x = 0, z = 0) {
      if (n === every) return;
      every = n;
      if (n) { snap(x, z); M.setVehicleEnv(A.texture, B.texture); M.envBox.value = 1; }
      else { M.setVehicleEnv(fixed.texture, fixed.texture); M.envBox.value = 0; M.envMix.value = 0; }
    },
    snap,
    /** Call once per frame before the main render. (x, z) = player, (vx, vz) = its velocity (m/s). */
    update(dt, x, z, vx, vz) {
      if (!every) return;
      if (Math.abs(z - lastZ) + Math.abs(x - lastX) > 25) { snap(x, z); return; } // teleported (race again): start again from here
      lastX = x; lastZ = z;
      cycle += dt;
      // ease towards the newest probe
      const m = M.envMix.value, step = dt / fade;
      M.envMix.value = target ? Math.min(1, m + step) : Math.max(0, m - step);
      if (face < 6) {
        if (tick++ % every) return;
        if (face === 0) { place(x + vx * 0.1, 1.25, z + vz * 0.1); pending = frameOf(cube.position.x, cube.position.z); } // a little ahead of the tuk-tuk
        renderFaces(face, face + 1); face++;
        return;
      }
      // all six faces are fresh: filter them into whichever target is fully faded out
      if (M.envMix.value !== target && hold++ < 40) return;
      hold = 0;
      pm.fromCubemap(cubeRT.texture, target ? A : B);
      (target ? M.probeA : M.probeB).value.copy(cube.position);
      (target ? M.frameA : M.frameB).value.fromArray(pending);
      target = 1 - target;
      fade = Math.min(0.4, Math.max(0.08, cycle * 0.8)); cycle = 0;
      face = 0; tick = 0;
    },
  };
}
